# LedgerAI — Database backups

The Supabase **Free plan has no automated backups and no Point-in-Time
Recovery**, so this repository produces its own: a weekly, encrypted logical
dump of the database, uploaded as a GitHub Actions artifact.

`.github/workflows/db-backup.yml` is the whole pipeline. This document covers
setting it up, running it, and restoring from it.

> **This repository is public.** Actions artifacts on a public repository can be
> downloaded by anyone signed in to GitHub, so the dump is encrypted with
> [`age`](https://age-encryption.org/) before it is uploaded. Plaintext dumps
> exist only on the runner, and only until the encryption step deletes them.

If the project is ever upgraded to a paid Supabase plan, keep Supabase's own
backups/PITR **as well** — this workflow is a complement, not a replacement for
point-in-time recovery. See `OPERATIONS.md` §2.

---

## 1. What the workflow does

Runs Sundays at **02:00 UTC** (and on demand via *workflow_dispatch*):

1. Installs the `postgresql-client` **major version that matches the server**
   (currently **17**) from the PostgreSQL APT repository (PGDG). The distro
   package is a different version, and `pg_dump` refuses to dump a server newer
   than itself.
2. Confirms the client matches the live server (`SELECT version()`), failing
   loudly if they have diverged.
3. Dumps the `public` and `auth` schemas in custom format
   (`ledgerai.dump`) — no roles, no ownership, no ACLs.
4. Writes a plaintext schema-only SQL file (`ledgerai-schema.sql`) for
   reference.
5. Sanity-checks the dump **before encrypting**: `pg_restore --list` must
   succeed, the `public` schema must be present, and the file must be larger
   than 10 KB.
6. Encrypts the dump to `ledgerai-YYYY-MM-DD.dump.age` with the configured
   public key, then deletes the plaintext and fails if any plaintext file
   remains.
7. Uploads **only** the `.age` file as the artifact `db-backup-YYYY-MM-DD`,
   retained for **90 days**.

Any error fails the job, which emails the repository owner. There is no
notification integration to maintain.

---

## 2. One-time setup

### a. Generate the encryption key

Do this on a trusted machine, ideally one you already use for secrets:

```bash
# Install age: https://github.com/FiloSottile/age/releases (pin a version
# and verify the checksum), or `apt install age` on recent Debian/Ubuntu.
age-keygen -o ledgerai-backup.key
```

It prints the public key:

```
Public key: age1ql3z7hjy54pw3hyww5ayyfg7zqgvc7w3j2elw8zmrj2kg5sfn9aqmcac8p
```

The same public key is stored in the file as a `# public key:` comment line, so
you can recover it later with
`grep '^# public key:' ledgerai-backup.key`.

**Handle the two halves differently:**

| | File | Where it lives |
| --- | --- | --- |
| **Private key** | `ledgerai-backup.key` | **Offline** — password manager, encrypted USB, printed copy in a safe. It never goes on a runner or into this repository. |
| **Public key** | the `age1…` line | In the `BACKUP_AGE_RECIPIENT` repository secret. Safe to publish. |

- **Lose the private key and every backup becomes unreadable.** There is no
  recovery — that is the point of public-key encryption.
- **Leak the private key** and anyone can decrypt the artifacts. Generate a new
  key pair, update the secret, and re-run the workflow to produce a backup
  encrypted to the new key.
- `.gitignore` ignores `*.key`, `*.dump`, and `*.age` so these cannot be
  committed by accident.

### b. Add the repository secrets

*Settings → Secrets and variables → Actions → New repository secret*:

| Secret | Value |
| --- | --- |
| `DIRECT_URL` | Supabase **session pooler** connection string, **port 5432** (*Connect → Session pooler*), or the direct database connection. This is the same value the app uses for `prisma migrate`/`db`. The workflow adds `sslmode=require` automatically if it is missing. |
| `BACKUP_AGE_RECIPIENT` | The `age1…` public key from step (a). |

Notes:

- Use the **session** pooler (port 5432) or direct connection, **never** the
  transaction pooler (port 6543) — `pg_dump` needs session-level features the
  transaction pooler rejects. The app's runtime `DATABASE_URL` is normally the
  transaction pooler, so it is not a substitute here.
- The URL is passed to each step through an environment variable and is never
  echoed, so it does not appear in the logs. Each step runs the value through
  `.github/scripts/normalize-direct-url.sh` first: it trims spaces/newlines,
  removes one pair of wrapping quotes and a leading `DIRECT_URL=`, rejects
  non-PostgreSQL URLs and port 6543, and adds `sslmode=require` when absent.
- Consider a dedicated role for backups. The default `postgres` role works and
  can read both dumped schemas, but a narrower role limits what a leaked secret
  could do.

### c. First run

*Actions → Database backup → Run workflow*. Then:

1. Check the job summary — it records the artifact name, size, and SHA-256.
2. Download the artifact and complete a **restore drill** (§5) at least once.
   A backup that has never been restored is not a verified backup.

---

## 3. Running it manually

The scheduled run is weekly; you can trigger one whenever you are about to do
something risky (a migration, a bulk import, a schema change).

```bash
# Via the GitHub CLI
gh workflow run db-backup.yml
gh run watch
```

Or *Actions → Database backup → Run workflow* in the browser.

**Local run (optional).** With `pg_dump`/`pg_restore` 17 and `age` on your
`PATH`:

```bash
export DIRECT_URL='postgresql://...session-pooler...?sslmode=require'

pg_dump "$DIRECT_URL" \
  --format=custom --no-owner --no-privileges \
  --schema=public --schema=auth --file=ledgerai.dump

pg_restore --list ledgerai.dump | head          # sanity check

age -r "$(grep '^# public key: ' ledgerai-backup.key | cut -d' ' -f4)" \
  -o "ledgerai-$(date -u +%F).dump.age" ledgerai.dump

rm -f ledgerai.dump                             # do not leave plaintext around
```

---

## 4. Route to the artifact

```bash
gh run list --workflow=db-backup.yml
gh run download <run-id> -n db-backup-YYYY-MM-DD
```

Or download it from the *Artifacts* section of the run page. Artifacts are
deleted after 90 days; the weekly schedule means there are normally about
thirteen available at any time.

---

## 5. Restore drill

> **This is a test-only drill. Never connect to or restore into production.**
> Use only the throwaway local Postgres 17 container below. Do not point these
> commands at `DATABASE_URL`, `DIRECT_URL`, or a Supabase project.

### Why the database needs preparation

The archive contains both the `auth` and `public` schemas. Public objects can
depend on Supabase-only schemas, extensions, and roles. A vanilla Postgres 17
container does not include those Supabase objects, so `pg_restore` can fail
with errors such as `schema "..." does not exist`. The drill creates empty
schema and role stubs and installs the required extensions before restoring.
These stubs are only for a disposable local drill, not for rebuilding a
Supabase project's managed schemas.

### Windows and PowerShell

PowerShell can strip double quotes from inline SQL (for example, around
`"uuid-ossp"`). Always write SQL to a file using a single-quoted here-string
(`@' ... '@`), copy it into the container, and run `psql` and `pg_restore`
inside the container with `docker exec`. This also keeps the restore target
unambiguously local.

### Drill procedure

Run these commands from a dedicated temporary directory outside the repository,
such as `C:\Users\<user>\ledgerai-restore-drill`.
Run the cleanup step even if an earlier step fails; never leave plaintext dump,
SQL, or log files behind.

1. Find the newest successful backup run and download its artifact:

   ```powershell
   gh run list --workflow=db-backup.yml --limit 20
   gh run download <run-id> -n db-backup-YYYY-MM-DD -D .
   Get-FileHash .\ledgerai-YYYY-MM-DD.dump.age -Algorithm SHA256
   ```

   Compare the file hash with the job summary line **"SHA-256 of the .age
   file"**. Do not compare it with GitHub's artifact digest, which covers the
   downloaded ZIP, or `AGE_SHA256` in the workflow logs, which is the checksum
   of the `age` tool archive.

2. Decrypt the artifact using the offline private key. Replace `<key path>`
   with the full path to `ledgerai-backup.key`:

   ```powershell
   age -d -i "<key path>" -o ledgerai.dump .\ledgerai-YYYY-MM-DD.dump.age
   ```

3. Start the throwaway container and wait until it accepts connections:

   ```powershell
   docker run --name ledgerai-drill -e POSTGRES_PASSWORD=drill -p 55432:5432 -d postgres:17

   $ready = $false
   for ($i = 0; $i -lt 60; $i++) {
     docker exec ledgerai-drill pg_isready -U postgres
     if ($LASTEXITCODE -eq 0) { $ready = $true; break }
     Start-Sleep -Seconds 2
   }
   if (-not $ready) { throw "Local Postgres did not become ready." }
   ```

4. Create `prepare.sql`. The role stubs are `NOLOGIN`; they are not usable
   credentials:

   ```powershell
   @'
   CREATE SCHEMA IF NOT EXISTS auth;
   CREATE SCHEMA IF NOT EXISTS extensions;
   CREATE SCHEMA IF NOT EXISTS storage;
   CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
   CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
   DO $$ BEGIN
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
   END $$;
   '@ | Set-Content -Encoding ascii prepare.sql

   docker cp .\prepare.sql ledgerai-drill:/tmp/prepare.sql
   docker cp .\ledgerai.dump ledgerai-drill:/tmp/ledgerai.dump
   docker exec ledgerai-drill psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/prepare.sql
   ```

5. Restore `auth` first, then `public`. Each command saves its stderr to a
   separate log inside the container; display and review both logs:

   ```powershell
   docker exec ledgerai-drill sh -c 'pg_restore -U postgres -d postgres --no-owner --no-privileges --schema=auth /tmp/ledgerai.dump 2>/tmp/auth.log'
   docker exec ledgerai-drill sh -c 'pg_restore -U postgres -d postgres --no-owner --no-privileges --schema=public /tmp/ledgerai.dump 2>/tmp/public.log'
   docker exec ledgerai-drill cat /tmp/auth.log
   docker exec ledgerai-drill cat /tmp/public.log
   ```

   Review every error line. Errors about grants or ownership can be expected
   for Supabase-managed objects; investigate other errors before treating the
   drill as successful.

6. Verify the restored copy as `postgres`. This script prints a row count for
   every public table, transaction counts by business name, the total, and the
   newest transaction date:

   ```powershell
   @'
   \set ON_ERROR_STOP on
   \pset format unaligned
   \pset tuples_only on
   SELECT format('SELECT %L || %L || count(*)::text FROM public.%I;', 'TABLE_COUNT|', tablename || '|', tablename)
   FROM pg_tables WHERE schemaname='public' ORDER BY tablename
   \gexec
   SELECT 'TRANSACTIONS_BY_BUSINESS|' || b.name || '|' || count(t.id)::text
   FROM public.businesses b LEFT JOIN public.transactions t ON t.business_id=b.id
   GROUP BY b.name ORDER BY b.name;
   SELECT 'TRANSACTION_TOTAL|' || count(*)::text FROM public.transactions;
   SELECT 'NEWEST_TRANSACTION_DATE|' || COALESCE(max(date)::text, 'NULL') FROM public.transactions;
   '@ | Set-Content -Encoding ascii verify.sql

   docker cp .\verify.sql ledgerai-drill:/tmp/verify.sql
   docker exec ledgerai-drill psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/verify.sql
   ```

   Compare the counts with the known production baseline and the expected demo
   business data if that seed had been applied before the backup run.

7. Remove all plaintext files and the throwaway container. Keep the encrypted
   `.age` file:

   ```powershell
   Get-ChildItem -File -Recurse |
     Where-Object { $_.Extension -in '.dump', '.sql', '.log' } |
     Remove-Item -Force
   docker rm -f ledgerai-drill
   ```

   The in-container dump and restore logs are removed with the container. Check
   that no plaintext `.dump`, `.sql`, or `.log` files remain in the temporary
   directory.

### Managed Supabase recovery notes

This local drill uses an empty `auth` schema. Do not restore Supabase-managed
`auth` objects over an existing Supabase project. For a real recovery, restore
into a new project or branch and let Supabase manage its own auth schema.
`auth.users` and `auth.identities` may be restored as data only when appropriate;
users will need to reset their passwords or be invited again.

The dump does not contain database roles/logins, Supabase Storage objects, or
project configuration such as auth providers, SMTP, redirect URLs, and API
keys. Schemas other than `public` and `auth` are not included. Reapply the
project settings separately. For the application data, confirm RLS is active
on the expected tables (see `SUPABASE_RLS.md`).

### Drill log

- **2026-12-22 — run 51073516925:** `.age` SHA-256 matched the job summary;
  local restore completed with zero errors. `ZootoDev` had 802 transactions,
  matching production. The demo business was absent because this backup ran
  before the demo seed.

---

## 6. Operating notes

- **Retention:** 90 days per artifact. If you need longer, download the
  `.age` files somewhere durable (they are encrypted, so they are safe to
  store) — but keep the key separate from them.
- **Scheduled workflows can be disabled.** GitHub disables scheduled workflows
  in a repository after **60 days without activity**. If the project goes
  quiet, either run the workflow manually now and then or add a trivial commit.
- **Client/server version drift.** The workflow pins `PG_CLIENT_MAJOR: "17"` and
  fails with a clear message if the server no longer matches. When Supabase
  upgrades Postgres, bump that value (and the package name) in the workflow.
- **Rotating the age key.** Generate a new pair, replace the
  `BACKUP_AGE_RECIPIENT` secret, re-run the workflow, and keep the old private
  key for as long as you need to read older artifacts.
- **Cost.** Actions is free for public repositories; artifacts count against
  the account's Actions storage allowance.

## 7. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `pg_dump: error: server version: 18.x; pg_dump version: 17.x` | Server was upgraded | Bump `PG_CLIENT_MAJOR` in the workflow |
| `could not translate host name`, `connection timed out`, or another socket error from `psql`/`pg_dump` | Malformed secret (quotes, newlines, a `DIRECT_URL=` prefix, or the wrong scheme), or the transaction pooler was used | Re-paste the bare session-pooler URL per §2b. The workflow now validates it before connecting and fails with a specific message instead. |
| `::error::DIRECT_URL is not a postgresql:// URL. Re-paste it without quotes.` | Secret contains quotes, a `DIRECT_URL=` prefix, stray whitespace/newlines, or is missing | Re-paste only the `postgresql://…` (or `postgres://…`) URL as the secret value, with no quotes or label. |
| `::error::DIRECT_URL points at the transaction pooler (6543). Backups need the session pooler (5432) or the direct connection.` | The transaction-pooler connection string was pasted into `DIRECT_URL` | Use *Connect → Session pooler* (port 5432) or the direct connection. The app's runtime transaction-pooler URL is not a substitute. |
| `The BACKUP_AGE_RECIPIENT secret is not set` | Secret missing/renamed | Add the `age1…` public key |
| `checksum did not match` | Corrupted or substituted age download | Re-run; if it persists, check the pinned values against the age release page |
| `permission denied for table …` while dumping `auth` | Role cannot read the auth schema | Use a role that can, or drop `--schema=auth` (accepting that auth data is then not backed up) |
| Artifact missing after a green run | Name/filename mismatch | Check the job summary; the summary and artifact are named from one timestamp |
| Decryption fails with `no identity matched any of the recipients` | Wrong private key | Use the key whose public half is in `BACKUP_AGE_RECIPIENT` |
