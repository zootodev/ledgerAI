import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const sourceRoot = join(process.cwd(), "src");

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function relativePath(path: string): string {
  return relative(process.cwd(), path).split(sep).join("/");
}

function parseSource(path: string) {
  return ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

function isExported(node: ts.Node): boolean {
  return (
    ts.canHaveModifiers(node) &&
    (ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ??
      false)
  );
}

function isUseServerModule(source: ts.SourceFile): boolean {
  const first = source.statements[0];
  return (
    first !== undefined &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use server"
  );
}

function exportedFunctions(source: ts.SourceFile): Array<{
  name: string;
  body: ts.Block;
}> {
  const result: Array<{ name: string; body: ts.Block }> = [];
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && isExported(statement) && statement.name && statement.body) {
      result.push({ name: statement.name.text, body: statement.body });
    } else if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        const initializer = declaration.initializer;
        if (
          ts.isIdentifier(declaration.name) &&
          initializer &&
          (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer)) &&
          initializer.body &&
          ts.isBlock(initializer.body)
        ) {
          result.push({ name: declaration.name.text, body: initializer.body });
        }
      }
    }
  }
  return result;
}

function callNames(node: ts.Node): Set<string> {
  const names = new Set<string>();
  const visit = (child: ts.Node) => {
    if (ts.isCallExpression(child) && ts.isIdentifier(child.expression)) {
      names.add(child.expression.text);
    }
    child.forEachChild(visit);
  };
  visit(node);
  return names;
}

const demoGuards = new Set([
  "assertNotDemo",
  "demoGuardResult",
  "isDemoSession",
  "requireWritableAuthContext",
]);

const actionExceptions = new Map([
  [
    "src/lib/auth/actions.ts:signOutAction",
    "Signing out is the intentional mutation that lets a visitor leave the shared demo.",
  ],
  [
    "src/lib/actions/rules.ts:getCategoryRulesAction",
    "This action only reads the authenticated business's rules; it performs no writes.",
  ],
  [
    "src/lib/actions/review.ts:listMoreReviewGroupsAction",
    "This action only reads the authenticated business's review queue; it performs no writes.",
  ],
]);

const routeExceptions = new Map([
  [
    "src/app/auth/demo/route.ts:POST",
    "This is the public demo entry: it is disabled by default, uses only the configured demo identity, and is IP/global rate limited.",
  ],
]);

describe("demo mutation guard inventory", () => {
  it("routes demo-blocked UI results through the shared neutral notice helper", () => {
    const consumers = [
      "src/components/review/review-view.tsx",
      "src/components/transactions/transactions-view.tsx",
      "src/components/transactions/transaction-form.tsx",
      "src/components/settings/categories-manager.tsx",
      "src/components/settings/accounts-manager.tsx",
      "src/components/settings/rules-manager.tsx",
      "src/components/settings/security-settings.tsx",
      "src/components/settings/account-settings.tsx",
      "src/components/settings/profile-settings.tsx",
      "src/components/settings/business-settings.tsx",
      "src/components/import/import-wizard.tsx",
      "src/components/onboarding/onboarding-form.tsx",
      "src/components/ask/ask-shell.tsx",
      "src/components/ask-v2/ask-v2-chat.tsx",
      "src/components/auth/login-form.tsx",
      "src/components/auth/signup-form.tsx",
      "src/components/auth/forgot-password-form.tsx",
      "src/components/auth/reset-password-form.tsx",
      "src/components/auth/resend-verification-form.tsx",
      "src/components/auth/mfa-challenge-form.tsx",
      "src/components/auth/email-confirm-card.tsx",
    ];

    for (const consumer of consumers) {
      const source = readFileSync(join(process.cwd(), consumer), "utf8");
      expect(
        source,
        `${consumer} must use the shared demo-action notice helper`,
      ).toMatch(/(?:showActionFailureNotice|showDemoActionNotice|useDemoActionNotice)/);
    }
  });

  it("requires a first-statement demo guard for every server-action export", () => {
    const discovered = new Set<string>();
    const failures: string[] = [];
    const actionPaths = [
      ...sourceFiles(join(sourceRoot, "lib", "actions")),
      join(sourceRoot, "lib", "auth", "actions.ts"),
      ...sourceFiles(join(sourceRoot, "app")).filter(
        (path) => path.split(sep).pop() === "actions.ts",
      ),
    ];

    for (const path of actionPaths) {
      const source = parseSource(path);
      if (!isUseServerModule(source)) continue;
      for (const action of exportedFunctions(source)) {
        const key = `${relativePath(path)}:${action.name}`;
        discovered.add(key);
        const exception = actionExceptions.get(key);
        if (exception) {
          expect(exception.trim().length, `${key} must have a reasoned exception`).toBeGreaterThan(20);
          continue;
        }
        const firstStatement = action.body.statements[0];
        if (!firstStatement || ![...callNames(firstStatement)].some((name) => demoGuards.has(name))) {
          failures.push(key);
        }
      }
    }

    for (const exception of actionExceptions.keys()) {
      expect(discovered.has(exception), `stale action exception: ${exception}`).toBe(true);
    }
    expect(failures).toEqual([]);
  });

  it("requires a demo check for every mutating route handler", () => {
    const discovered = new Set<string>();
    const failures: string[] = [];
    const methods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
    const routeChecks = new Set([...demoGuards, "isDemoEmail", "isDemoUser"]);

    for (const path of sourceFiles(sourceRoot).filter((file) => file.endsWith(`${sep}route.ts`))) {
      const source = parseSource(path);
      for (const handler of exportedFunctions(source)) {
        if (!methods.has(handler.name)) continue;
        const key = `${relativePath(path)}:${handler.name}`;
        discovered.add(key);
        const exception = routeExceptions.get(key);
        if (exception) {
          expect(exception.trim().length, `${key} must have a reasoned exception`).toBeGreaterThan(20);
          continue;
        }
        if (![...callNames(handler.body)].some((name) => routeChecks.has(name))) failures.push(key);
      }
    }

    for (const exception of routeExceptions.keys()) {
      expect(discovered.has(exception), `stale route exception: ${exception}`).toBe(true);
    }
    expect(failures).toEqual([]);
  });

  it("rejects account exports for the demo before consuming an export limit", () => {
    const accountExport = readFileSync(
      join(sourceRoot, "app", "account", "export", "route.ts"),
      "utf8",
    );
    expect(accountExport.indexOf("isDemoUser(user)")).toBeGreaterThan(-1);
    expect(accountExport.indexOf("isDemoUser(user)")).toBeLessThan(
      accountExport.indexOf('consumeConfiguredLimit("account:export"'),
    );
  });
});
