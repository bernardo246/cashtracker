// @vitest-environment node
// Teste LOCAL com os PDFs reais do usuário (docs/modelos_extrato, fora do git). Pulado sem a pasta (CI).
// Só compara contagens, datas e somas; nunca imprime descrições nem valores.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  csvToRows, decodeStatementBytes, detectCsvMapping, findPeriod, parseOfx, parsePdfLines, readCsvTable, type ParsedRow,
} from "@cash/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { readPdfText, setPdfjsLoader } from "./read-pdf";

const DIR = fileURLToPath(new URL("../../../../../docs/modelos_extrato/", import.meta.url));
const has = existsSync(DIR);
const find = (suffix: string) => (has ? readdirSync(DIR).find((f) => f.endsWith(suffix)) : undefined);
const bytes = (name: string) => new Uint8Array(readFileSync(DIR + name));

async function readPdf(name: string) {
  const { lines } = await readPdfText(bytes(name));
  const period = findPeriod(`${name}\n${lines.join("\n")}`);
  expect(period !== null, `${name.slice(-8)}: período encontrado`).toBe(true);
  return { period: period!, ...parsePdfLines(lines, period!) };
}
const inPeriod = (rows: ParsedRow[], p: { from: string; to: string }) =>
  rows.filter((r) => r.occurredOn >= p.from && r.occurredOn <= p.to);
const fingerprint = (rows: ParsedRow[]) => JSON.stringify({
  dates: rows.map((r) => r.occurredOn).sort(),
  expense: rows.filter((r) => r.type === "expense").reduce((a, r) => a + r.amountCents, 0),
  income: rows.filter((r) => r.type === "income").reduce((a, r) => a + r.amountCents, 0),
});

beforeAll(() => setPdfjsLoader(() => import("pdfjs-dist/legacy/build/pdf.mjs")));

describe.skipIf(!has)("PDFs reais (local)", () => {
  it("F4: linhas do PDF Itaú iguais às do F2 no período comum", async () => {
    const pdf = await readPdf(find("-PAI.pdf")!);
    const ofx = parseOfx(decodeStatementBytes(bytes(find("-PAI.ofx")!))).rows;
    expect(pdf.rows.length > 0, "F4: alguma linha").toBe(true);
    expect(fingerprint(inPeriod(pdf.rows, pdf.period)) === fingerprint(inPeriod(ofx, pdf.period)), "F4 vs F2: datas e somas").toBe(true);
  });

  it("F6: 20 linhas, iguais às do F5", async () => {
    const pdf = await readPdf(find("-MAE.pdf")!);
    const table = readCsvTable(decodeStatementBytes(bytes(find("-MAE.csv")!)));
    const csv = csvToRows(table, detectCsvMapping(table)!).rows;
    expect(pdf.rows.length, "F6: linhas").toBe(20);
    expect(pdf.candidates.length, "F6: candidatas").toBe(0);
    expect(fingerprint(pdf.rows) === fingerprint(csv), "F6 vs F5: datas e somas").toBe(true);
  });
});
