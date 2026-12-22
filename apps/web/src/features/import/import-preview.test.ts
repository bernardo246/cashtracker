// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const WEB = fileURLToPath(new URL("../../../", import.meta.url));
const SCRIPT = join(WEB, "scripts/import-preview.mjs");
const FAKE_CPF = "123.456.789-09";

// OFX sintético: IFOOD (regra), PADARIA com CPF fictício (vai para a IA) e um crédito desconhecido (vai para a IA)
const OFX = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>PAYMENT<DTPOSTED>20261103<TRNAMT>-48.90<FITID>1<MEMO>IFOOD *PIZZARIA
</STMTTRN><STMTTRN><TRNTYPE>PAYMENT<DTPOSTED>20261104<TRNAMT>-10.00<FITID>2<MEMO>PIX ENVIADO PADARIA ${FAKE_CPF}
</STMTTRN><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261105<TRNAMT>500.00<FITID>3<MEMO>TED RECEBIDA EMPRESA EXEMPLO
</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

let base: string;
const run = (args: string[]) => spawnSync("node", [SCRIPT, ...args], { cwd: WEB, encoding: "utf8" });
const logOf = (out: string) => readFileSync(join(out, readdirSync(out).find((f) => f.endsWith(".previa-ia.log"))!), "utf8");

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "previa-"));
  mkdirSync(join(base, "in"));
  writeFileSync(join(base, "in", "extrato-01-11-2026-a-30-11-2026.ofx"), OFX);
});

describe("import:preview", () => {
  it("grava o log com resumo e pedidos numerados", () => {
    const out = join(base, "out1");
    const r = run([join(base, "in"), "--saida", out]);
    expect(r.status).toBe(0);
    const log = logOf(out);
    expect(log).toContain("RESUMO");
    expect(log).toContain("linhas casadas por regra: 1");
    expect(log).toContain("linhas que iriam para a IA de categorização: 2");
    expect(log).toMatch(/=== PEDIDO 1\/1 — categorização ===/);
    expect(log).toContain('"data_collection": "deny"');
    expect(r.stdout).not.toContain("PADARIA");
  });

  it("o log não contém o CPF fictício e contém [removido]", () => {
    const out = join(base, "out2");
    run([join(base, "in"), "--saida", out]);
    const log = logOf(out);
    expect(log).not.toContain(FAKE_CPF);
    expect(log).toContain("[removido]");
  });

  it("--comparar acrescenta a seção ANTES → DEPOIS", () => {
    const out = join(base, "out3");
    run([join(base, "in"), "--saida", out, "--comparar"]);
    expect(logOf(out)).toContain("=== ANTES → DEPOIS ===");
  });

  it("--comparar mostra no terminal o antes e o depois, com o trecho removido marcado", () => {
    const r = run([join(base, "in"), "--saida", join(base, "out5"), "--comparar"]);
    expect(r.stdout).toContain("o que vai para a IA");
    expect(r.stdout).toContain(`− PIX ENVIADO PADARIA [-${FAKE_CPF}-]`);
    expect(r.stdout).toContain("+ PIX ENVIADO PADARIA {+[removido]+}");
    expect(r.stdout).toContain("= TED RECEBIDA EMPRESA EXEMPLO");
    expect(r.stdout).not.toContain("\u001b["); // saída redirecionada: sem cores ANSI
  });

  it("sem --comparar o terminal não mostra descrições", () => {
    const r = run([join(base, "in"), "--saida", join(base, "out6")]);
    expect(r.stdout).not.toContain("PADARIA");
    expect(r.stdout).not.toContain(FAKE_CPF);
  });

  it("--tipo saidas só gera pedidos com type expense", () => {
    const out = join(base, "out4");
    run([join(base, "in"), "--saida", out, "--tipo", "saidas"]);
    const log = logOf(out);
    expect(log).toContain("linhas que iriam para a IA de categorização: 1");
    expect(log).not.toContain('\\"description\\":\\"TED RECEBIDA');
  });

  it("recusa --saida dentro do repositório que não é ignorada (código 1)", () => {
    const inside = join(WEB, "tmp-previa-teste");
    const r = run([join(base, "in"), "--saida", inside]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("A pasta de saída precisa estar fora do git");
    expect(existsSync(inside)).toBe(false);
  });

  it("o script não usa rede", () => {
    const src = readFileSync(SCRIPT, "utf8") + readFileSync(join(WEB, "scripts/pdf-node.mjs"), "utf8") + readFileSync(join(WEB, "scripts/read-statement.mjs"), "utf8");
    for (const banned of ["fetch(", "node:http", "node:https", '"http"', '"https"']) expect(src).not.toContain(banned);
    expect(execFileSync("node", ["--check", SCRIPT]).toString()).toBe("");
  });
});
