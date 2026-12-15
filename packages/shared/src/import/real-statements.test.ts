// Teste LOCAL com os extratos reais do usuário (docs/modelos_extrato, fora do git).
// Só compara contagens, datas e somas; nunca imprime descrições nem valores. Pulado no CI.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { decodeStatementBytes } from "./decode.js";
import { csvToRows, detectCsvMapping, readCsvTable } from "./csv.js";
import { parseOfx } from "./ofx.js";
import type { ParsedRow } from "../schemas/imports.js";

const DIR = fileURLToPath(new URL("../../../../docs/modelos_extrato/", import.meta.url));
const has = existsSync(DIR);
const find = (suffix: string) => (has ? readdirSync(DIR).find((f) => f.endsWith(suffix)) : undefined);
const read = (name: string) => decodeStatementBytes(new Uint8Array(readFileSync(DIR + name)));

const readCsv = (name: string) => {
  const table = readCsvTable(read(name));
  const m = detectCsvMapping(table);
  return m ? csvToRows(table, m).rows : [];
};
/** Resumo sem dados: datas ordenadas e somas por tipo. */
const fingerprint = (rows: ParsedRow[]) => JSON.stringify({
  dates: rows.map((r) => r.occurredOn).sort(),
  expense: rows.filter((r) => r.type === "expense").reduce((a, r) => a + r.amountCents, 0),
  income: rows.filter((r) => r.type === "income").reduce((a, r) => a + r.amountCents, 0),
});

describe.skipIf(!has)("extratos reais (local)", () => {
  it("F1: OFX Santander → 41 linhas, 0 puladas", () => {
    const f = find("-OFX.ofx");
    expect(f !== undefined, "F1: arquivo encontrado").toBe(true);
    const r = parseOfx(read(f!));
    expect(r.rows.length, "F1: linhas").toBe(41);
    expect(r.skipped, "F1: puladas").toBe(0);
  });

  it("F2: OFX Itaú → 3 linhas, 2 puladas (saldos)", () => {
    const f = find("-PAI.ofx");
    expect(f !== undefined, "F2: arquivo encontrado").toBe(true);
    const r = parseOfx(read(f!));
    expect(r.rows.length, "F2: linhas").toBe(3);
    expect(r.skipped, "F2: puladas").toBe(2);
  });

  it("F3: TXT Itaú → 3 linhas, iguais às do F2", () => {
    const txt = readCsv(find("-PAI.txt")!);
    const ofx = parseOfx(read(find("-PAI.ofx")!)).rows;
    expect(txt.length, "F3: linhas").toBe(3);
    expect(fingerprint(txt) === fingerprint(ofx), "F3 vs F2: mesmas datas e somas").toBe(true);
  });

  it("F5: CSV Inter → 20 linhas", () => {
    expect(readCsv(find("-MAE.csv")!).length, "F5: linhas").toBe(20);
  });
});
