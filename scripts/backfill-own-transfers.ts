/**
 * Tenant-scoped backfill for committed own-transfer rows.
 *
 * Finds transactions whose transfer counterparty matches a configured account
 * holder name, using the same normaliser/matcher as the review flow. Dry-run is
 * the default and writes nothing.
 *
 * Usage:
 *   npx tsx scripts/backfill-own-transfers.ts --business <uuid> [--dry-run] [--summary]
 *   npx tsx scripts/backfill-own-transfers.ts --business <uuid> --apply --expected-count <rows>
 *
 * --apply writes a JSON backup outside the repo before changing anything, then
 * marks matched rows as transfer (type=transfer, category cleared, confidence
 * cleared). Do not run --apply against production without reviewing the dry run.
 */
import { config } from "dotenv";
import path from "node:path";
import { getPrismaClient } from "../src/lib/db/client";
import {
  displayOwnTransferDirection,
  matchOwnTransfer,
} from "../src/lib/review/own-transfer";
import { writeRowSnapshot, type SnapshotRow } from "./snapshot";

config({ path: path.resolve(process.cwd(), ".env.local") });
config();

interface Args {
  businessId: string;
  apply: boolean;
  summary: boolean;
  expectedCount?: number;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string) => {
    const index = argv.indexOf(flag);
    return index === -1 ? undefined : argv[index + 1];
  };
  const businessId = get("--business");
  if (!businessId) {
    throw new Error("Missing --business <uuid>. This backfill is always tenant-scoped.");
  }
  const expectedCountValue = get("--expected-count");
  const expectedCount =
    expectedCountValue === undefined ? undefined : Number(expectedCountValue);
  if (
    expectedCount !== undefined &&
    (!Number.isSafeInteger(expectedCount) || expectedCount < 0)
  ) {
    throw new Error("--expected-count must be a non-negative integer.");
  }
  const apply = argv.includes("--apply");
  if (apply && expectedCount === undefined) {
    throw new Error("--apply requires --expected-count <rows>.");
  }
  return {
    businessId,
    apply,
    summary: argv.includes("--summary"),
    expectedCount,
  };
}

function money(value: number, currency: string): string {
  return `${currency} ${value.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const prisma = getPrismaClient();
  if (!prisma) throw new Error("DATABASE_URL is not configured.");

  const business = await prisma.business.findUnique({
    where: { id: args.businessId },
    select: { id: true, name: true, currency: true, accountHolderNames: true },
  });
  if (!business) throw new Error("Business not found for the supplied --business id.");

  const holderNames = business.accountHolderNames ?? [];
  console.log(`Business: ${business.name} (${business.id})`);
  console.log(`Account holder names: ${holderNames.length > 0 ? holderNames.join(" | ") : "(none)"}`);

  const rows = await prisma.transaction.findMany({
    where: { businessId: args.businessId },
    select: {
      id: true,
      date: true,
      description: true,
      amount: true,
      type: true,
      categoryId: true,
      aiConfidence: true,
      updatedAt: true,
      category: { select: { name: true, type: true } },
    },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });

  const currency = business.currency || "NGN";
  const matched = rows.flatMap((row) => {
    const match = matchOwnTransfer(row.description, holderNames);
    if (!match) return [];
    const alreadyOwnTransfer = row.type === "transfer" && row.categoryId === null;
    return [{ row, match, alreadyOwnTransfer }];
  });

  const toChange = matched.filter((item) => !item.alreadyOwnTransfer);
  const already = matched.filter((item) => item.alreadyOwnTransfer);
  const total = matched.reduce((sum, item) => sum + Math.abs(Number(item.row.amount.toString())), 0);
  const changeTotal = toChange.reduce(
    (sum, item) => sum + Math.abs(Number(item.row.amount.toString())),
    0,
  );

  if (!args.summary) {
    for (const item of matched) {
      const currentCategory = item.row.category
        ? `${item.row.category.name} (${item.row.category.type})`
        : "none";
      const proposed = item.alreadyOwnTransfer
        ? "no change (already own transfer)"
        : "type=transfer, category=null, aiConfidence=null";
      console.log(
        [
          item.row.date.toISOString().slice(0, 10),
          money(Math.abs(Number(item.row.amount.toString())), currency),
          `[${item.row.type}]`,
          `category=${currentCategory}`,
          `counterparty="${item.match.counterparty}"`,
          `holder="${item.match.matchedHolder}"`,
          `direction=${displayOwnTransferDirection(item.row.description, item.match.direction)}`,
          `-> ${proposed}`,
          `| ${item.row.description}`,
        ].join(" "),
      );
    }
  }

  console.log(`Matched rows: ${matched.length}`);
  console.log(`Already own transfer: ${already.length}`);
  console.log(`Rows to change: ${toChange.length}`);
  console.log(`Matched total (absolute): ${money(total, currency)}`);
  console.log(`Change total (absolute): ${money(changeTotal, currency)}`);
  console.log(args.apply ? "Mode: APPLY" : "Mode: DRY RUN (no writes)");

  if (args.expectedCount !== undefined && toChange.length !== args.expectedCount) {
    throw new Error(
      `Expected ${args.expectedCount} rows to change, found ${toChange.length}; no backup or database writes performed.`,
    );
  }

  if (args.apply) {
    if (toChange.length === 0) {
      console.log("Nothing to apply.");
      return;
    }

    const expectedCount = args.expectedCount;
    if (expectedCount === undefined) {
      throw new Error("--apply requires --expected-count <rows>.");
    }

    const snapshotRows: SnapshotRow[] = toChange.map((item) => ({
      id: item.row.id,
      type: item.row.type,
      categoryId: item.row.categoryId,
      aiConfidence: item.row.aiConfidence?.toString() ?? null,
      updatedAt: item.row.updatedAt.toISOString(),
    }));
    const snapshotPath = await writeRowSnapshot(
      "backfill-own-transfers",
      args.businessId,
      snapshotRows,
    );
    console.log(`Snapshot: ${snapshotPath}`);

    const ids = toChange.map((item) => item.row.id);
    const result = await prisma.$transaction(
      async (tx) => {
        const updateResult = await tx.transaction.updateMany({
          where: { businessId: args.businessId, id: { in: ids } },
          data: { type: "transfer", categoryId: null, aiConfidence: null },
        });
        if (updateResult.count !== expectedCount) {
          throw new Error(
            `Expected ${expectedCount} updated rows, received ${updateResult.count}; transaction rolled back.`,
          );
        }
        return updateResult;
      },
      { timeout: 300_000, maxWait: 30_000 },
    );
    console.log(`Applied: ${result.count} rows marked as own transfer.`);
  } else {
    console.log("No changes written (dry run).");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
