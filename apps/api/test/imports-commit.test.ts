import type { CategoryDto, ImportCommitResponse, ImportDto, ImportSuggestResponse, ParsedRow } from "@cash/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { imports, transactions } from "../src/db/schema.js";
import { instantClock } from "./fakes/import-ai.js";
import { buildTestApp, closeTestApps, resetDb, testEnv } from "./helpers/app.js";
import { registerUser } from "./helpers/users.js";

afterEach(closeTestApps);

type Ctx = Awaited<ReturnType<typeof buildTestApp>>;
let ctx: Ctx;
let app: FastifyInstance;
const logs: string[] = [];

async function setup(withLogs = false) {
  logs.length = 0;
  ctx = await buildTestApp({
    importAi: null, aiClock: instantClock,
    ...(withLogs && { env: testEnv({ LOG_LEVEL: "info" }), logStream: { write: (m: string) => void logs.push(m) } }),
  });
  app = ctx.app;
  await resetDb(ctx.deps.sql);
}

const auth = (t: string) => ({ authorization: `Bearer ${t}` });
const call = (t: string, method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) =>
  app.inject({ method, url, headers: auth(t), ...(payload && { payload }) });
const row = (description: string, categoryId: string, o: Partial<ParsedRow> = {}) => ({
  occurredOn: "2026-11-03", description, amountCents: 1000, type: "expense", externalId: null, origin: "ofx", categoryId, ...o,
});
const commit = (t: string, rows: object[], o: object = {}) =>
  call(t, "POST", "/imports", { fileName: "extrato.ofx", format: "ofx", typeFilter: "all", rows, ...o });
async function cats(t: string): Promise<CategoryDto[]> {
  return (await call(t, "GET", "/categories?includeArchived=true")).json<CategoryDto[]>();
}
const byName = (c: CategoryDto[], name: string, type = "expense") => c.find((x) => x.name === name && x.type === type)!;
const count = async (table: typeof imports | typeof transactions) => (await ctx.deps.db.select().from(table)).length;

describe("POST /imports", () => {
  it("grava lote e lançamentos com source_* e devolve created", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const c = await cats(accessToken);
    const long = `IFOOD *PIZZARIA ${"X".repeat(200)}`;
    const res = await commit(accessToken, [
      row(long, byName(c, "Delivery").id, { externalId: "FIT-1" }),
      row("SALARIO EMPRESA", byName(c, "Salário", "income").id, { type: "income", occurredOn: "2026-11-05" }),
    ]);
    expect(res.statusCode).toBe(201);
    const body = res.json<ImportCommitResponse>();
    expect(body.created).toBe(2);
    const [imp] = await ctx.deps.db.select().from(imports);
    expect(imp).toMatchObject({ id: body.importId, fileName: "extrato.ofx", format: "ofx", typeFilter: "all", rowCount: 2, periodFrom: "2026-11-03", periodTo: "2026-11-05" });
    const txs = await ctx.deps.db.select().from(transactions).where(eq(transactions.importId, body.importId));
    const ifood = txs.find((t) => t.externalId === "FIT-1")!;
    expect(ifood.description).toHaveLength(140);
    expect(ifood.sourceDescription).toBe(long);
    expect(ifood.sourceKey).toBe(`IFOOD PIZZARIA ${"X".repeat(200)}`);
  });

  it("categoria arquivada no meio → 400 CATEGORY_ARCHIVED e nada gravado", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const c = await cats(accessToken);
    await call(accessToken, "PATCH", `/categories/${byName(c, "Lazer").id}`, { archived: true });
    const res = await commit(accessToken, [row("A", byName(c, "Mercado").id), row("B", byName(c, "Lazer").id)]);
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: { code: string } }>().error.code).toBe("CATEGORY_ARCHIVED");
    expect(await count(imports)).toBe(0);
    expect(await count(transactions)).toBe(0);
  });

  it("tipo diferente da categoria → 400 TYPE_MISMATCH e nada gravado", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const c = await cats(accessToken);
    const res = await commit(accessToken, [row("A", byName(c, "Salário", "income").id)]);
    expect(res.json<{ error: { code: string } }>().error.code).toBe("TYPE_MISMATCH");
    expect(await count(transactions)).toBe(0);
  });

  it("S8: falha no meio do commit não deixa lote nem lançamentos", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const c = await cats(accessToken);
    await call(accessToken, "PATCH", `/categories/${byName(c, "Lazer").id}`, { archived: true });
    await commit(accessToken, [row("A", byName(c, "Mercado").id), row("B", byName(c, "Moradia").id), row("C", byName(c, "Lazer").id)]);
    expect(await count(imports)).toBe(0);
    expect(await count(transactions)).toBe(0);
  });

  it("S3: commit com categoria de outro usuário → 404 e nada gravado", async () => {
    await setup();
    const a = await registerUser(app);
    const b = await registerUser(app);
    const res = await commit(a.accessToken, [row("A", byName(await cats(b.accessToken), "Mercado").id)]);
    expect(res.statusCode).toBe(404);
    expect(await count(transactions)).toBe(0);
  });

  it("S3: commit com campo extra (userId/sourceKey) → 400", async () => {
    await setup();
    const { accessToken, user } = await registerUser(app);
    const id = byName(await cats(accessToken), "Mercado").id;
    expect((await commit(accessToken, [row("A", id)], { userId: user.id })).statusCode).toBe(400);
    expect((await commit(accessToken, [{ ...row("A", id), sourceKey: "X" }])).statusCode).toBe(400);
  });

  it("S3: PATCH /transactions com sourceKey → 400", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const c = await cats(accessToken);
    await commit(accessToken, [row("A", byName(c, "Mercado").id)]);
    const [tx] = await ctx.deps.db.select().from(transactions);
    expect((await call(accessToken, "PATCH", `/transactions/${tx!.id}`, { sourceKey: "X" })).statusCode).toBe(400);
  });

  it("S2: descrições com aspas, ; e DROP TABLE passam intactas por suggest, commit e list, e a tabela continua existindo", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const id = byName(await cats(accessToken), "Mercado").id;
    const evil = ["'); DROP TABLE app.transactions; --", "' OR 1=1 --"];
    const sug = await call(accessToken, "POST", "/imports/suggest", { rows: evil.map((d) => ({ ...row(d, id), categoryId: undefined })) });
    expect(sug.statusCode).toBe(200);
    expect(sug.json<ImportSuggestResponse>().rows).toHaveLength(2);
    expect((await commit(accessToken, evil.map((d) => row(d, id)), { fileName: "'; DROP TABLE app.imports; --.ofx" })).statusCode).toBe(201);
    const txs = await ctx.deps.db.select().from(transactions);
    expect(txs.map((t) => t.sourceDescription).sort()).toEqual([...evil].sort());
    expect((await call(accessToken, "GET", "/imports")).json<ImportDto[]>()[0]!.fileName).toBe("'; DROP TABLE app.imports; --.ofx");
  });

  it("S4: commit com NUL e U+202E na descrição grava o texto saneado (sem 500)", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    const res = await commit(accessToken, [row("LOJA\u0000 X‮Y", byName(await cats(accessToken), "Mercado").id)]);
    expect(res.statusCode).toBe(201);
    const [tx] = await ctx.deps.db.select().from(transactions);
    expect(tx!.sourceDescription).toBe("LOJA XY");
  });

  it("S4: fileName '../../etc/passwd' é gravado como 'passwd'", async () => {
    await setup();
    const { accessToken } = await registerUser(app);
    await commit(accessToken, [row("A", byName(await cats(accessToken), "Mercado").id)], { fileName: "../../etc/passwd" });
    const [imp] = await ctx.deps.db.select().from(imports);
    expect(imp!.fileName).toBe("passwd");
  });

  it("S7: logs do commit não contêm a descrição nem o nome do arquivo", async () => {
    await setup(true);
    const { accessToken } = await registerUser(app);
    await commit(accessToken, [row("LOJA SECRETA XPTO", byName(await cats(accessToken), "Mercado").id)], { fileName: "arquivo-secreto.ofx" });
    const all = logs.join("\n");
    expect(all).not.toContain("SECRETA");
    expect(all).not.toContain("arquivo-secreto");
  });
});

describe("GET /imports e DELETE /imports/:id", () => {
  async function seeded() {
    await setup();
    const u = await registerUser(app);
    const c = await cats(u.accessToken);
    const res = await commit(u.accessToken, [
      row("A", byName(c, "Mercado").id), row("B", byName(c, "Mercado").id), row("C", byName(c, "Mercado").id),
    ]);
    return { ...u, c, importId: res.json<ImportCommitResponse>().importId };
  }

  it("GET lista remaining e edited", async () => {
    const { accessToken, c, importId } = await seeded();
    const txs = await ctx.deps.db.select().from(transactions);
    await call(accessToken, "PATCH", `/transactions/${txs[0]!.id}`, { categoryId: byName(c, "Lazer").id });
    await call(accessToken, "DELETE", `/transactions/${txs[1]!.id}`);
    const list = (await call(accessToken, "GET", "/imports")).json<ImportDto[]>();
    expect(list).toEqual([{ id: importId, fileName: "extrato.ofx", format: "ofx", createdAt: expect.any(String) as string, rowCount: 3, remaining: 2, edited: 1 }]);
  });

  it("S3: GET /imports não lista lotes de outro usuário", async () => {
    await seeded();
    const other = await registerUser(app);
    expect((await call(other.accessToken, "GET", "/imports")).json<ImportDto[]>()).toEqual([]);
  });

  it("DELETE apaga o lote e os lançamentos em cascata", async () => {
    const { accessToken, importId } = await seeded();
    expect((await call(accessToken, "DELETE", `/imports/${importId}`)).statusCode).toBe(204);
    expect(await count(imports)).toBe(0);
    expect(await count(transactions)).toBe(0);
    expect((await call(accessToken, "GET", "/transactions?month=2026-11")).json<{ items: unknown[] }>().items).toEqual([]);
  });

  it("S3: DELETE de lote de outro usuário → 404 e lote intacto", async () => {
    const { importId } = await seeded();
    const other = await registerUser(app);
    expect((await call(other.accessToken, "DELETE", `/imports/${importId}`)).statusCode).toBe(404);
    expect((await call(other.accessToken, "DELETE", "/imports/nao-e-uuid")).statusCode).toBe(404);
    expect(await count(transactions)).toBe(3);
  });

  it("lançamentos importados alimentam o histórico do /imports/suggest", async () => {
    const { accessToken, c } = await seeded();
    const sug = (await call(accessToken, "POST", "/imports/suggest", { rows: [{ ...row("A 05/11", ""), categoryId: undefined }] }))
      .json<ImportSuggestResponse>();
    expect(sug.rows[0]).toMatchObject({ source: "historico", categoryId: byName(c, "Mercado").id });
  });

  it("corrigir a categoria depois muda a sugestão seguinte", async () => {
    const { accessToken, c } = await seeded();
    const txs = await ctx.deps.db.select().from(transactions);
    for (const t of txs) await call(accessToken, "PATCH", `/transactions/${t.id}`, { categoryId: byName(c, "Lazer").id });
    const sug = (await call(accessToken, "POST", "/imports/suggest", { rows: [{ ...row("A", ""), categoryId: undefined }] }))
      .json<ImportSuggestResponse>();
    expect(sug.rows[0]!.categoryId).toBe(byName(c, "Lazer").id);
  });
});
