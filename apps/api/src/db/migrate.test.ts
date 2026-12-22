import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "./client.js";
import { runMigrations } from "./migrate.js";
import { resetDb } from "../../test/helpers/app.js";

const url = process.env.DATABASE_URL ?? "postgres://cash:cash@localhost:5432/cash_test";
const { sql, close } = createDb(url);

// Recria o schema do zero; ao final deixa o banco migrado para os demais arquivos de teste.
beforeAll(async () => {
  await sql.unsafe("DROP SCHEMA IF EXISTS app CASCADE");
});
afterAll(async () => {
  await runMigrations(sql);
  await close();
});

describe("runMigrations", () => {
  it("aplica as migrations na primeira vez e nada na segunda", async () => {
    expect(await runMigrations(sql)).toEqual(["0001_init.sql", "0002_imports.sql"]);
    expect(await runMigrations(sql)).toEqual([]);
    const [row] = await sql<{ r: string | null }[]>`SELECT to_regclass('app.transactions')::text AS r`;
    expect(row?.r).not.toBeNull();
  });

  it("0002 marca/cria a categoria Outros protegida de cada tipo para usuários existentes", async () => {
    await sql.unsafe("DROP SCHEMA app CASCADE");
    const only0001 = mkdtempSync(join(tmpdir(), "mig-"));
    copyFileSync(new URL("./migrations/0001_init.sql", import.meta.url), join(only0001, "0001_init.sql"));
    expect(await runMigrations(sql, pathToFileURL(`${only0001}/`))).toEqual(["0001_init.sql"]);

    const [a] = await sql<{ id: string }[]>`INSERT INTO app.users (email, name) VALUES ('a@x.com', 'A') RETURNING id`;
    const [b] = await sql<{ id: string }[]>`INSERT INTO app.users (email, name) VALUES ('b@x.com', 'B') RETURNING id`;
    await sql`INSERT INTO app.categories (user_id, name, type, icon, color, archived_at) VALUES
      (${a!.id}, 'Outros', 'expense', 'Ellipsis', '#94A69C', now()),
      (${a!.id}, 'outros', 'income', 'Gift', '#3ECF8E', NULL),
      (${a!.id}, 'Mercado', 'expense', 'ShoppingCart', '#34D399', NULL),
      (${b!.id}, 'Outros', 'expense', 'Ellipsis', '#94A69C', NULL)`;

    expect(await runMigrations(sql)).toEqual(["0002_imports.sql"]);
    const rows = await sql<{ user_id: string; name: string; type: string; archived: boolean; icon: string }[]>`
      SELECT user_id, name, type, archived_at IS NOT NULL AS archived, icon
      FROM app.categories WHERE is_fallback ORDER BY user_id, type`;
    const of = (u: string) => rows.filter((r) => r.user_id === u);
    expect(of(a!.id).map((r) => [r.type, r.name, r.archived])).toEqual([["expense", "Outros", false], ["income", "outros", false]]);
    expect(of(b!.id).map((r) => [r.type, r.name, r.archived, r.icon])).toEqual([
      ["expense", "Outros", false, "Ellipsis"], ["income", "Outros", false, "Ellipsis"],
    ]);
    await expect(
      sql`INSERT INTO app.categories (user_id, name, type, icon, color, is_fallback) VALUES (${a!.id}, 'Extra', 'income', 'Gift', '#3ECF8E', true)`,
    ).rejects.toThrow(/unique|duplicate/i);
  });

  it("roda como role sem CREATE no banco quando o schema já existe", async () => {
    const role = "cash_migrator_test";
    const pw = "migrator_test_pw";
    await sql.unsafe(`DROP ROLE IF EXISTS ${role}`);
    await sql.unsafe(`CREATE ROLE ${role} LOGIN PASSWORD '${pw}'`);
    try {
      await sql.unsafe(`GRANT USAGE, CREATE ON SCHEMA app TO ${role}`);
      await sql.unsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO ${role}`);
      const u = new URL(url);
      u.username = role;
      u.password = pw;
      const restricted = createDb(u.toString());
      try {
        expect(await runMigrations(restricted.sql)).toEqual([]);
      } finally {
        await restricted.close();
      }
    } finally {
      await sql.unsafe(`REVOKE ALL ON ALL TABLES IN SCHEMA app FROM ${role}`);
      await sql.unsafe(`REVOKE ALL ON SCHEMA app FROM ${role}`);
      await sql.unsafe(`DROP ROLE ${role}`);
    }
  });

  it("rejeita lançamento cujo tipo difere do tipo da categoria", async () => {
    const [u] = await sql<{ id: string }[]>`
      INSERT INTO app.users (email, name) VALUES ('a@b.com', 'A') RETURNING id`;
    const [c] = await sql<{ id: string }[]>`
      INSERT INTO app.categories (user_id, name, type, icon, color)
      VALUES (${u!.id}, 'Mercado', 'expense', 'ShoppingCart', '#fff') RETURNING id`;
    await expect(
      sql`INSERT INTO app.transactions (user_id, category_id, type, amount_cents, occurred_on)
          VALUES (${u!.id}, ${c!.id}, 'income', 100, '2026-01-01')`,
    ).rejects.toThrow(/tipo/i);
    await sql`INSERT INTO app.transactions (user_id, category_id, type, amount_cents, occurred_on)
              VALUES (${u!.id}, ${c!.id}, 'expense', 100, '2026-01-01')`;
  });

  it("resetDb esvazia as tabelas sem apagar o controle de migrations", async () => {
    await resetDb(sql);
    const [t] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM app.transactions`;
    const [u] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM app.users`;
    const [m] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM app.schema_migrations`;
    expect([t!.n, u!.n]).toEqual([0, 0]);
    expect(m!.n).toBe(2);
  });
});
