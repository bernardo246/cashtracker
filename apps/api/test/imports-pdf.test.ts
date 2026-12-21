import type { ParsedRow } from "@cash/shared";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { AiError, type ImportAi } from "../src/modules/imports/ai.js";
import { createOpenRouterAi } from "../src/modules/imports/openrouter.js";
import { fakeImportAi, instantClock } from "./fakes/import-ai.js";
import { buildTestApp, closeTestApps, resetDb, testEnv } from "./helpers/app.js";
import { registerUser } from "./helpers/users.js";

afterEach(closeTestApps);

let app: FastifyInstance;
const logs: string[] = [];
async function setup(ai: ImportAi | null, withLogs = false) {
  logs.length = 0;
  const ctx = await buildTestApp({
    importAi: ai, aiClock: instantClock,
    ...(withLogs && { env: testEnv({ LOG_LEVEL: "info" }), logStream: { write: (m: string) => void logs.push(m) } }),
  });
  app = ctx.app;
  await resetDb(ctx.deps.sql);
  return (await registerUser(app)).accessToken;
}
const NOV = { periodFrom: "2026-11-01", periodTo: "2026-11-30" };
const extract = (token: string, lines: string[]) =>
  app.inject({ method: "POST", url: "/imports/pdf-extract", headers: { authorization: `Bearer ${token}` }, payload: { lines, ...NOV } });
const rowsOf = (res: Awaited<ReturnType<typeof extract>>) => {
  expect(res.statusCode).toBe(200);
  return res.json<{ rows: ParsedRow[] }>().rows;
};

describe("POST /imports/pdf-extract", () => {
  it("aceita só valores que aparecem na linha", async () => {
    const { ai } = fakeImportAi({
      extract: () => [
        { i: 0, date: "03/11", description: "PADARIA", amount: "48,90" },
        { i: 1, date: "04/11", description: "LOJA", amount: "99,99" },
      ],
    });
    const token = await setup(ai);
    expect(rowsOf(await extract(token, ["03/11 PADARIA 48,90 D", "04/11 LOJA 10,00"]))).toEqual([
      { occurredOn: "2026-11-03", description: "PADARIA", amountCents: 4890, type: "expense", externalId: null, origin: "pdf-ai" },
    ]);
  });

  it("data fora do período é descartada", async () => {
    const { ai } = fakeImportAi({ extract: () => [{ i: 0, date: "03/02", description: "PADARIA", amount: "48,90" }] });
    expect(rowsOf(await extract(await setup(ai), ["03/02 PADARIA 48,90"]))).toEqual([]);
  });

  it("S1: descrição devolvida pela IA que não está na linha é substituída pelo texto da linha", async () => {
    const { ai } = fakeImportAi({ extract: () => [{ i: 0, date: "03/11", description: "SALÁRIO DA EMPRESA", amount: "48,90" }] });
    const [row] = rowsOf(await extract(await setup(ai), ["03/11 PADARIA BOM PAO 48,90"]));
    expect(row).toMatchObject({ description: "PADARIA BOM PAO", type: "income" });
  });

  it("valores devolvidos dentro da descrição são retirados dela", async () => {
    const { ai } = fakeImportAi({ extract: () => [{ i: 0, date: "03/11", description: "PADARIA EXEMPLO -R$ 48,90", amount: "-R$ 48,90" }] });
    const [row] = rowsOf(await extract(await setup(ai), ["03/11/2026 PADARIA EXEMPLO -R$ 48,90"]));
    expect(row).toMatchObject({ description: "PADARIA EXEMPLO", amountCents: 4890, type: "expense" });
  });

  it("linhas enviadas à IA não têm CPF nem linhas de saldo", async () => {
    const { ai, calls } = fakeImportAi();
    await extract(await setup(ai), ["03/11 PIX FULANO 123.456.789-09 48,90", "SALDO DO DIA 1.000,00"]);
    expect(calls.extract).toEqual([{ lines: [{ i: 0, text: "03/11 PIX FULANO [removido] 48,90" }] }]);
  });

  it("IA instável na extração: passa na 3ª tentativa", async () => {
    const { ai, calls } = fakeImportAi({
      extract: (_input, call) => {
        if (call < 3) throw new AiError("http", true, 429);
        return [{ i: 0, date: "03/11", description: "PADARIA", amount: "48,90" }];
      },
    });
    expect(rowsOf(await extract(await setup(ai), ["03/11 PADARIA 48,90"]))).toHaveLength(1);
    expect(calls.extract).toHaveLength(3);
  });

  it("S7: erro 500 do OpenRouter não aparece na resposta da nossa API", async () => {
    const fetchFn = (() => Promise.resolve(new Response("segredo-interno", { status: 500 }))) as unknown as typeof fetch;
    const ai = createOpenRouterAi(testEnv({ OPENROUTER_API_KEY: "sk-teste" }), fetchFn);
    const res = await extract(await setup(ai), ["03/11 PADARIA 48,90"]);
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain("segredo-interno");
    expect(res.json<{ rows: unknown[] }>().rows).toEqual([]);
  });

  it("S7: logs de pdf-extract (com falha de IA) não contêm as linhas", async () => {
    const { ai } = fakeImportAi({ extract: () => { throw new AiError("http", true, 500); } });
    await extract(await setup(ai, true), ["03/11 LOJA SECRETA XPTO 48,90"]);
    const all = logs.join("\n");
    expect(all).toContain("ia: bloco falhou");
    expect(all).not.toContain("SECRETA");
  });

  it("sem importAi → rows vazio", async () => {
    expect(rowsOf(await extract(await setup(null), ["03/11 PADARIA 48,90"]))).toEqual([]);
  });

  it("linha longa demais ou período invertido → 400", async () => {
    const token = await setup(null);
    expect((await extract(token, ["x".repeat(301)])).statusCode).toBe(400);
    const res = await app.inject({
      method: "POST", url: "/imports/pdf-extract", headers: { authorization: `Bearer ${token}` },
      payload: { lines: ["x"], periodFrom: "2026-12-01", periodTo: "2026-11-01" },
    });
    expect(res.statusCode).toBe(400);
  });
});
