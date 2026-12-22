/* ============================================================
 * LedgerAI - Demo data seed (Phase 10)
 * ------------------------------------------------------------
 * Loads the Zooto Fashion Store demo business so the dashboard,
 * analytics, categories, rules and insights have realistic data
 * to render. Runs via the Prisma seed hook:
 *
 *     npm run db:seed            -> seed (create/refresh demo data)
 *     npm run db:seed -- -- --reset -> delete demo business data first
 *
 * SAFETY
 * ------
 * This seed operates EXCLUSIVELY on the demo user/business, never on
 * real users' data. Production runs require NODE_ENV=production and
 * SEED_ALLOW=production and must be started manually by an operator.
 * It resolves the demo identity by email and touches
 * only rows owned by that demo business (accounts, transactions,
 * category rules, imports). System categories (business_id IS NULL) are
 * only ensured, never deleted. Reset deletes the demo business's own
 * rows only. Running this is harmless to any real user's data.
 *
 * The demo user is a real Supabase auth user created via the Admin API
 * (service role). public.users.id mirrors auth.users.id, matching the
 * sign-up flow (see src/lib/services/auth.ts).
 *
 * Requires env: DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL,
 *               SUPABASE_SERVICE_ROLE_KEY, SEED_ALLOW, SEED_DEMO_PASSWORD
 * ============================================================ */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { getPrismaClient } from "../src/lib/db/client";
import { ensureSystemCategories } from "../src/lib/services/categories";
import { transactionFingerprint } from "../src/lib/finance/engine";
import {
  demoEmailFromEnv,
  DEMO_PASSWORD_ENV,
  demoPasswordFromEnv,
  demoSeedAllowed,
} from "../src/lib/security/demo-seed";
import {
  DEMO_TRANSACTIONS,
  expandDemoTransactions,
} from "../src/lib/security/demo-transactions";

const DEMO_NAME = "Zooto Fashion Store";
const DEMO_BUSINESS_NAME = "Zooto Fashion Store";
const DEMO_BUSINESS_TYPE = "retail";
const DEMO_CURRENCY = "NGN";
const DEMO_COUNTRY = "NG";

/* ------------------------------------------------------------
 * Demo accounts
 * ------------------------------------------------------------ */
const DEMO_ACCOUNTS: { name: string; institution: string }[] = [
  { name: "GTBank Current", institution: "GTBank" },
  { name: "Moniepoint Business", institution: "Moniepoint" },
  { name: "Opay Wallet", institution: "Opay" },
];

/* ------------------------------------------------------------
 * A few deterministic learned rules so Settings -> Rules shows data
 * (mirrors how category learning persists corrections).
 * ------------------------------------------------------------ */
const DEMO_RULES: { pattern: string; category: string }[] = [
  { pattern: "MTN", category: "Utilities" },
  { pattern: "UBER", category: "Transportation" },
  { pattern: "BOLT", category: "Transportation" },
  { pattern: "META", category: "Marketing" },
];

/* ------------------------------------------------------------
 * main
 * ------------------------------------------------------------ */
async function main() {
  const reset = process.argv.includes("--reset");
  const demoEmail = demoEmailFromEnv(process.env);

  const gate = demoSeedAllowed(process.env);
  if (!gate.allowed) {
    throw new Error(gate.reason);
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "Demo seed requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (to create/confirm the demo auth user). See .env.example.",
    );
  }

  const prisma = getPrismaClient();
  if (!prisma) throw new Error("DATABASE_URL is not configured.");

  /* 1. Resolve the demo Supabase auth user (create + confirm if absent). */
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const { data: existing, error: lookupError } = await admin.auth.admin.listUsers();
  if (lookupError) throw new Error(`Unable to look up demo user: ${lookupError.message}`);
  const demoAuthUser = existing?.users.find((u) => u.email === demoEmail) ?? null;

  let demoUserId: string;
  if (demoAuthUser) {
    demoUserId = demoAuthUser.id;
  } else {
    // The password is never embedded in source: it is read from the
    // environment at runtime and only ever used after the environment-specific
    // seed gate above has explicitly authorised this run.
    const demoPassword = demoPasswordFromEnv(process.env);
    if (!demoPassword) {
      throw new Error(
        `Creating the demo auth user requires the ${DEMO_PASSWORD_ENV} env var ` +
          "(see .env.example). The demo user already exists " +
          "for databases where it was seeded previously, so refresh runs do not need it.",
      );
    }
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: demoEmail,
      password: demoPassword,
      email_confirm: true,
      user_metadata: { name: DEMO_NAME },
    });
    if (createError) throw new Error(`Unable to create demo user: ${createError.message}`);
    demoUserId = created.user.id;
    console.log(`Created demo auth user ${demoEmail}.`);
  }

  /* 2. Mirror the public.users profile row. */
  await prisma.user.upsert({
    where: { id: demoUserId },
    update: { email: demoEmail, name: DEMO_NAME },
    create: { id: demoUserId, email: demoEmail, name: DEMO_NAME },
  });

  /* 3. Resolve the demo business (create if absent). */
  let demoBusiness = await prisma.business.findFirst({
    where: { userId: demoUserId },
    orderBy: { createdAt: "asc" },
  });
  if (!demoBusiness) {
    demoBusiness = await prisma.business.create({
      data: {
        userId: demoUserId,
        name: DEMO_BUSINESS_NAME,
        type: DEMO_BUSINESS_TYPE,
        country: DEMO_COUNTRY,
        currency: DEMO_CURRENCY,
        size: "small",
        goals: ["Track monthly profit", "Control inventory spending"],
      },
    });
    console.log(`Created demo business "${DEMO_BUSINESS_NAME}".`);
  }
  const businessId = demoBusiness.id;

  /* 4. Reset: delete ONLY this demo business's rows (production untouched). */
  if (reset) {
    await prisma.categoryRule.deleteMany({ where: { businessId } });
    await prisma.import.deleteMany({ where: { businessId } });
    await prisma.insight.deleteMany({ where: { businessId } });
    await prisma.transaction.deleteMany({ where: { businessId } });
    await prisma.account.deleteMany({ where: { businessId } });
    console.log(`Reset demo business data for "${DEMO_BUSINESS_NAME}".`);
  }

  /* 5. Ensure system categories exist (already idempotent). */
  await ensureSystemCategories(prisma);
  const categoryByName = new Map<string, string>();
  const systemCategories = await prisma.category.findMany({ where: { businessId: null } });
  const systemByKey = new Map(systemCategories.map((c) => [`${c.type}:${c.name}`, c.id]));
  for (const c of systemCategories) categoryByName.set(`${c.type}:${c.name}`, c.id);
  const sys = (name: string, type: "income" | "expense") => systemByKey.get(`${type}:${name}`);

  /* 6. Create demo accounts (idempotent by name). */
  const accountByName = new Map<string, string>();
  for (const acc of DEMO_ACCOUNTS) {
    const existingAcc = await prisma.account.findFirst({
      where: { businessId, name: acc.name },
      select: { id: true },
    });
    if (existingAcc) {
      accountByName.set(acc.name, existingAcc.id);
      continue;
    }
    const createdAcc = await prisma.account.create({
      data: {
        businessId,
        name: acc.name,
        institution: acc.institution,
        currency: DEMO_CURRENCY,
      },
      select: { id: true, name: true },
    });
    accountByName.set(createdAcc.name, createdAcc.id);
  }

  /* 7. Create train of transactions (idempotent: skip when fingerprint exists). */
  const existingFingerprints = new Set(
    (await prisma.transaction.findMany({
      where: { businessId, fingerprint: { not: null } },
      select: { fingerprint: true },
    })).map((t) => t.fingerprint).filter(Boolean) as string[],
  );

  for (const txn of expandDemoTransactions(DEMO_TRANSACTIONS, new Date())) {
    const categoryId =
      txn.type !== "transfer" && txn.category ? sys(txn.category, txn.type) : null;
    const accountId = txn.account ? accountByName.get(txn.account) : null;
    const fingerprint = transactionFingerprint({
      date: txn.date,
      type: txn.type,
      description: txn.description,
      amount: txn.amount,
      reference: txn.reference ?? null,
    });
    if (existingFingerprints.has(fingerprint)) continue;

    await prisma.transaction.create({
      data: {
        businessId,
        accountId,
        date: new Date(`${txn.date}T00:00:00Z`),
        description: txn.description,
        amount: txn.amount,
        type: txn.type,
        categoryId,
        source: txn.source ?? "bank",
        reference: txn.reference ?? null,
        aiConfidence: txn.aiConfidence,
        fingerprint,
      },
    });
  }

  /* 8. Create learned category rules (idempotent via unique constraint). */
  for (const rule of DEMO_RULES) {
    const categoryId = sys(rule.category, "expense");
    const existingRule = await prisma.categoryRule.findFirst({
      where: { businessId, matchType: "merchant", pattern: rule.pattern },
      select: { id: true },
    });
    if (existingRule) continue;
    await prisma.categoryRule.create({
      data: {
        businessId,
        matchType: "merchant",
        pattern: rule.pattern,
        categoryId,
        categoryName: rule.category,
      },
    });
  }

  /* 9. Summary. */
  const txCount = await prisma.transaction.count({ where: { businessId } });
  console.log("--------------------------------------------------");
  console.log(`Demo business : ${DEMO_BUSINESS_NAME}`);
  console.log(`Sign-in email  : ${demoEmail}`);
  console.log(
    `Sign-in pass   : set via ${DEMO_PASSWORD_ENV} (supplied at runtime; never printed)`,
  );
  console.log(`Transactions   : ${txCount} (${txCount === 0 ? "none" : "present"})`);
  console.log(`Reset          : run "npm run db:seed -- -- --reset" to refresh`);
  console.log("--------------------------------------------------");
}

main().catch((e) => {
  console.error(`Demo seed failed: ${e.message}`);
  process.exit(1);
});
