import type { CategoryDto, ImportSuggestResponse, ParsedRow } from "@cash/shared";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { transactions } from "../src/db/schema.js";
import { AiError } from "../src/modules/imports/ai.js";
import { fakeImportAi, instantClock, refOf } from "./fakes/import-ai.js";
import { buildTestApp, closeTestApps, resetDb, testEnv } from "./helpers/app.js";
import { registerUser } from "./helpers/users.js";

afterEach(closeTestApps);

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;
let app: FastifyInstance;
const logs: string[] = [];

async function setup(ai?: ReturnType<typeof fakeImportAi>["ai"], withLogs = false) {
  logs.length = 0;
  ctx = await buildTestApp({
    importAi: ai ?? null,
    aiClock: instantClock,
    ...(withLogs && { env: testEnv({ LOG_LEVEL: "info" }), logStream: { write: (m: string) => void logs.push(m) } }),
  });
  app = ctx.app;
  await resetDb(ctx.deps.sql);
}

const row = (description: string, o: Partial<ParsedRow> = {}): ParsedRow => ({
  occurredOn: "2026-11-03", description, amountCents: 1000, type: "expense", externalId: null, origin: "ofx", ...o,
});
const suggest = (token: string, rows: ParsedRow[]) =>
  app.inject({ method: "POST", url: "/imports/suggest", headers: { authorization: `Bearer ${token}` }, payload: { rows } });
async function categories(token: string): Promise<CategoryDto[]> {
  return (await app.inject({ method: "GET", url: "/categories?includeArchived=true", headers: { authorization: `Bearer ${token}` } }))
    .json<CategoryDto[]>();
}
const byName = (cats: CategoryDto[], name: string, type = "expense") => cats.find((c) => c.name === name && c.type === type)!;
async function history(userId: string, categoryId: string, sourceKey: string, o: Partial<typeof transactions.$inferInsert> = {}) {
  await ctx.deps.db.insert(transactions).values({
    userId, categoryId, type: "expense", amountCents: 500, occurredOn: "2026-10-01", sourceKey, ...o,
  });
}

describe("POST /imports/suggest", () => {
  it("ordem histórico → regra → IA → padrão", async () => {
    const { ai } = fakeImportAi({
      categorize: (input) => input.rows.filter((r) => r.description === "LOJA NOVA").map((r) => ({ i: r.i, c: refOf(input, "Lazer", "expense") })),
    });
    await setup(ai);
    const { accessToken, user } = await registerUser(app);
    const cats = await categories(accessToken);
    await history(user.id, byName(cats, "Mercado").id, "PADARIA CENTRAL");

    const res = await suggest(accessToken, [row("PADARIA CENTRAL 03/11"), row("IFOOD *X"), row("LOJA NOVA"), row("XYZ")]);
    expect(res.statusCode).toBe(200);
    const body = res.json<ImportSuggestResponse>();
    expect(body.aiFailed).toBe(false);
    expect(body.rows.map((r) => [r.index, r.source, cats.find((c) => c.id === r.categoryId)!.name])).toEqual([
      [0, "historico", "Mercado"], [1, "regra", "Delivery"], [2, "ia", "Lazer"], [3, "padrao", "Outros"],
    ]);
  });

  it("histórico ignora categoria arquivada e usa o próximo mais recente", async () => {
    await setup();
    const { accessToken, user } = await registerUser(app);
    const cats = await categories(accessToken);
    await history(user.id, byName(cats, "Mercado").id, "PADARIA", { occurredOn: "2026-09-01" });
    await history(user.id, byName(cats, "Lazer").id, "PADARIA", { occurredOn: "2026-10-01" });
    await app.inject({
      method: "PATCH", url: `/categories/${byName(cats, "Lazer").id}`, headers: { authorization: `Bearer ${accessToken}` },
      payload: { archived: true },
    });
    const body = (await suggest(accessToken, [row("PADARIA")])).json<ImportSuggestResponse>();
    expect(body.rows[0]).toMatchObject({ source: "historico", categoryId: byName(cats, "Mercado").id });
  });

  it("S1: resposta com ref fora da lista, uuid real de categoria, tipo trocado ou campo extra é descartada", async () => {
    let lazerId = "";
    const { ai } = fakeImportAi({
      categorize: (input) => [
        { i: 0, c: "c999" },
        { i: 1, c: lazerId },
        { i: 2, c: refOf(input, "Salário", "income") },
        { i: 3, c: refOf(input, "Lazer", "expense"), extra: true },
        { i: 3, c: refOf(input, "Lazer", "expense") },
        { i: 99, c: refOf(input, "Lazer", "expense") },
      ],
    });
    await setup(ai);
    const { accessToken } = await registerUser(app);
    lazerId = byName(await categories(accessToken), "Lazer").id;
    const body = (await suggest(accessToken, ["A1", "A2", "A3", "A4"].map((d) => row(d)))).json<ImportSuggestResponse>();
    expect(body.rows.map((r) => r.source)).toEqual(["padrao", "padrao", "padrao", "ia"]);
  });

  it("IA instável: o bloco falha 2 vezes com 429 e passa na 3ª; sugestões usadas e aiFailed=false", async () => {
    const { ai, calls } = fakeImportAi({
      categorize: (input, n) => {
        if (n < 3) throw new AiError("http", true, 429);
        return [{ i: 0, c: refOf(input, "Lazer", "expense") }];
      },
    });
    await setup(ai);
    const { accessToken } = await registerUser(app);
    const body = (await suggest(accessToken, [row("LOJA NOVA")])).json<ImportSuggestResponse>();
    expect(calls.categorize).toHaveLength(3);
    expect(body).toMatchObject({ aiFailed: false, rows: [{ source: "ia" }] });
  });

  it("IA: bloco 2 esgota as tentativas → bloco 1 mantém as sugestões e aiFailed=true", async () => {
    const { ai } = fakeImportAi({
      categorize: (input) => {
        if (input.rows.length === 50) throw new AiError("timeout", true);
        return input.rows.map((r) => ({ i: r.i, c: refOf(input, "Lazer", "expense") }));
      },
    });
    await setup(ai);
    const { accessToken } = await registerUser(app);
    const rows = Array.from({ length: 150 }, (_, k) => row(`LOJA ${String.fromCharCode(65 + (k % 26))}${k}`));
    const body = (await suggest(accessToken, rows)).json<ImportSuggestResponse>();
    expect(body.aiFailed).toBe(true);
    expect(body.rows.slice(0, 100).every((r) => r.source === "ia")).toBe(true);
    expect(body.rows.slice(100).every((r) => r.source === "padrao")).toBe(true);
  });

  it("sem importAi: nunca chama a IA e aiFailed=false", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    expect((await suggest(accessToken, [row("XYZ")])).json<ImportSuggestResponse>()).toMatchObject({
      aiFailed: false, rows: [{ source: "padrao" }],
    });
  });

  it("a IA recebe descrições sem CPF e sem valor/data", async () => {
    const { ai, calls } = fakeImportAi();
    await setup(ai);
    const { accessToken } = await registerUser(app);
    await suggest(accessToken, [row("PIX FULANO 123.456.789-09", { amountCents: 4321 })]);
    const sent = calls.categorize[0]!;
    expect(JSON.stringify(sent)).not.toContain("123.456.789-09");
    expect(JSON.stringify(sent)).not.toContain("4321");
    expect(JSON.stringify(sent)).not.toContain("2026-11-03");
    expect(Object.keys(sent.rows[0]!).sort()).toEqual(["description", "i", "type"]);
  });

  it("duplicate por FITID e transfer por nome do usuário", async () => {
    await setup();
    const { accessToken, user } = await registerUser(app, { name: "Ana Souza" });
    await history(user.id, byName(await categories(accessToken), "Mercado").id, "QUALQUER", { externalId: "F1", occurredOn: "2026-11-01" });
    const body = (await suggest(accessToken, [
      row("COMPRA X", { externalId: "F1" }), row("PIX ENVIADO ANA M SOUZA"), row("PADARIA"),
    ])).json<ImportSuggestResponse>();
    expect(body.rows.map((r) => [r.duplicate, r.transfer])).toEqual([[true, false], [false, true], [false, false]]);
  });

  it("duplicado contra lançamento digitado à mão: mesma data, valor e tipo", async () => {
    await setup();
    const { accessToken, user } = await registerUser(app);
    const mercado = byName(await categories(accessToken), "Mercado").id;
    await ctx.deps.db.insert(transactions).values({ userId: user.id, categoryId: mercado, type: "expense", amountCents: 1000, occurredOn: "2026-11-03" });
    const body = (await suggest(accessToken, [row("PADARIA"), row("PADARIA")])).json<ImportSuggestResponse>();
    expect(body.rows.map((r) => r.duplicate)).toEqual([true, false]);
  });

  it("S3: suggest não usa histórico nem duplicados de outro usuário", async () => {
    await setup();
    const other = await registerUser(app);
    const otherCats = await categories(other.accessToken);
    await history(other.user.id, byName(otherCats, "Lazer").id, "PADARIA", { externalId: "F1", occurredOn: "2026-11-03", amountCents: 1000 });
    const { accessToken } = await registerUser(app);
    const body = (await suggest(accessToken, [row("PADARIA", { externalId: "F1" })])).json<ImportSuggestResponse>();
    expect(body.rows[0]).toMatchObject({ source: "padrao", duplicate: false });
  });

  it("S7: logs de suggest (com falha de IA) não contêm a descrição nem o nome do usuário", async () => {
    const { ai } = fakeImportAi({ categorize: () => { throw new AiError("http", true, 500); } });
    await setup(ai, true);
    const { accessToken } = await registerUser(app, { name: "Zeferina Quintanilha" });
    const body = (await suggest(accessToken, [row("LOJA SECRETA XPTO")])).json<ImportSuggestResponse>();
    expect(body.aiFailed).toBe(true);
    const all = logs.join("\n");
    expect(all).toContain("ia: bloco falhou");
    expect(all).not.toContain("SECRETA");
    expect(all).not.toContain("Zeferina");
  });

  it("1.001 linhas → 400 VALIDATION_ERROR", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const res = await suggest(accessToken, Array.from({ length: 1001 }, () => row("X")));
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: { code: string } }>().error.code).toBe("VALIDATION_ERROR");
  });
});

describe("rotas de importação", () => {
  it("conta criada pela API antiga (sem Outros marcada) não quebra: a marca é recuperada", async () => {
    await setup();
    const { accessToken, user } = await registerUser(app);
    const { sql } = ctx.deps;
    await sql`UPDATE app.categories SET is_fallback = false WHERE user_id = ${user.id}`;
    await sql`DELETE FROM app.categories WHERE user_id = ${user.id} AND type = 'income' AND name = 'Outros'`;
    const res = await suggest(accessToken, [row("XYZ"), row("ABC", { type: "income" })]);
    expect(res.statusCode).toBe(200);
    const cats = await categories(accessToken);
    expect(cats.filter((c) => c.isFallback).map((c) => [c.name, c.type]).sort()).toEqual([["Outros", "expense"], ["Outros", "income"]]);
    expect(res.json<ImportSuggestResponse>().rows.map((r) => r.categoryId)).toEqual([byName(cats, "Outros").id, byName(cats, "Outros", "income").id]);
  });

  const ROUTES: { method: "POST" | "GET" | "DELETE"; url: string }[] = [
    { method: "POST", url: "/imports/suggest" }, { method: "POST", url: "/imports/pdf-extract" }, { method: "POST", url: "/imports" }, { method: "GET", url: "/imports" },
    { method: "DELETE", url: "/imports/00000000-0000-4000-8000-000000000000" },
  ];
  it("S3: as 5 rotas de importação exigem autenticação (401)", async () => {
    await setup();
    for (const r of ROUTES) expect((await app.inject({ ...r, payload: {} })).statusCode, `${r.method} ${r.url}`).toBe(401);
  });
});
