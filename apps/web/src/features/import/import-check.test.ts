// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { buildTestPdf } from "./test-pdf";

const SCRIPT = fileURLToPath(new URL("../../../scripts/import-check.mjs", import.meta.url));
const run = (...args: string[]) => spawnSync("node", [SCRIPT, ...args], { encoding: "utf8" });
let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "check-"));
  writeFileSync(join(dir, "a.ofx"), `OFXHEADER:100
<OFX><BANKTRANLIST>
<STMTTRN><DTPOSTED>20261103<TRNAMT>-48.90<FITID>1<MEMO>LOJA SECRETA
</STMTTRN><STMTTRN><DTPOSTED>20261105<TRNAMT>1500.00<FITID>2<MEMO>FULANO SECRETO
</STMTTRN><STMTTRN><DTPOSTED>20261105<TRNAMT>9.00<FITID>3<MEMO>SALDO TOTAL
</STMTTRN></BANKTRANLIST></OFX>`);
  writeFileSync(join(dir, "b.csv"), "Data;Descrição;Valor;Saldo\n03/11/2026;LOJA SECRETA;-10,00;90,00\n04/11/2026;OUTRA SECRETA;-20,00;70,00");
  writeFileSync(join(dir, "c.pdf"), buildTestPdf([["Periodo: 01/11/2026 a 30/11/2026", "03/11/2026 LOJA SECRETA -7,00", "COISA SECRETA 5,00"]]));
  writeFileSync(join(dir, "d.xlsx"), "ignorado");
});

describe("import:check", () => {
  it("mostra contagens, período e somas de cada arquivo", () => {
    const r = run(dir);
    expect(r.status, r.stderr).toBe(0);
    const out = r.stdout.replace(/\u00A0/g, " ");
    expect(out).toMatch(/a\.ofx[\s\S]*linhas: 2 · puladas: 1 · candidatas: 0[\s\S]*período: 03\/11\/2026 a 05\/11\/2026[\s\S]*saídas: R\$ 48,90[\s\S]*entradas: R\$ 1\.500,00/);
    expect(out).toMatch(/b\.csv[\s\S]*colunas: data=1 \(Data\), descrição=2 \(Descrição\), valor=3 \(Valor\)[\s\S]*saídas: R\$ 30,00/);
    expect(out).toMatch(/c\.pdf[\s\S]*linhas: 1 · puladas: 0 · candidatas: 1[\s\S]*saídas: R\$ 7,00/);
    expect(out).not.toContain("d.xlsx");
  });

  it("nunca imprime descrições", () => {
    const r = run(dir);
    expect(r.stdout + r.stderr).not.toMatch(/SECRET/);
  });

  it("pasta inexistente ou sem argumento → mensagem de uso e código 1", () => {
    for (const r of [run(join(dir, "nao-existe")), run()]) {
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("Uso: import:check <pasta>");
    }
  });

  it("não usa rede", () => {
    const src = ["import-check.mjs", "read-statement.mjs"].map((f) => readFileSync(join(SCRIPT, "..", f), "utf8")).join("");
    for (const banned of ["fetch(", "node:http", "node:https"]) expect(src).not.toContain(banned);
  });
});
