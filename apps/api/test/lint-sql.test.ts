import { rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const PROBE = fileURLToPath(new URL("../src/modules/__lint_probe__.ts", import.meta.url));

it("S2: lint falha com sql.raw e .unsafe( dentro de modules", async () => {
  writeFileSync(PROBE, [
    'import { sql } from "drizzle-orm";',
    'export const a = sql.raw("SELECT 1");',
    'export const b = (c: { unsafe(q: string): void }) => c.unsafe("SELECT 1");',
    "",
  ].join("\n"));
  try {
    const [result] = await new ESLint({ cwd: ROOT }).lintFiles([PROBE]);
    const rules = result!.messages.map((m) => m.ruleId);
    expect(rules).toContain("no-restricted-properties");
    expect(rules).toContain("no-restricted-syntax");
  } finally {
    rmSync(PROBE, { force: true });
  }
}, 60_000);
