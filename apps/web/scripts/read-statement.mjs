// Leitura LOCAL de um extrato com os mesmos leitores do app (usada por import:preview e import:check). Sem rede.
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { createInterface } from "node:readline";
import {
  csvToRows, decodeStatementBytes, detectCsvMapping, findPeriod, parseOfx, parsePdfLines, readCsvTable,
} from "@cash/shared";
import { readPdfLinesNode } from "./pdf-node.mjs";

export const SUPPORTED = new Set([".ofx", ".csv", ".txt", ".pdf"]);
// pnpm --filter roda o script em apps/web; caminhos relativos valem a partir de onde o comando foi chamado
export const BASE = process.env.INIT_CWD ?? process.cwd();

function askHidden(question) {
  if (!process.stdin.isTTY) return Promise.resolve(null);
  return new Promise((done) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, (v) => { rl.close(); process.stdout.write("\n"); done(v); });
  });
}

async function readPdf(file, bytes) {
  try {
    return await readPdfLinesNode(bytes.slice());
  } catch (err) {
    if (err?.name !== "PasswordException") throw err;
    const pw = await askHidden(`Senha do PDF ${basename(file)} (não é gravada): `);
    if (pw === null) throw new Error("PDF com senha: rode no terminal para digitar a senha.", { cause: err });
    return await readPdfLinesNode(bytes, pw);
  }
}

/** { format, rows, skipped, candidates, period, mapping, header }; mapping null = colunas não detectadas. */
export async function readStatement(file) {
  const name = basename(file);
  const ext = extname(file).toLowerCase();
  const bytes = new Uint8Array(readFileSync(file));
  const base = { rows: [], skipped: 0, candidates: [], mapping: undefined, header: null };
  if (ext === ".ofx") return { ...base, format: "OFX", period: findPeriod(name), ...parseOfx(decodeStatementBytes(bytes)) };
  if (ext === ".pdf") {
    const lines = await readPdf(file, bytes);
    const period = findPeriod(`${name}\n${lines.join("\n")}`);
    return { ...base, format: "PDF", period, ...(period && parsePdfLines(lines, period)) };
  }
  const table = readCsvTable(decodeStatementBytes(bytes));
  const mapping = detectCsvMapping(table);
  const period = findPeriod(`${name}\n${table.preamble.join("\n")}`);
  return { ...base, format: "CSV/TXT", period, mapping, header: table.header, ...(mapping && csvToRows(table, mapping)) };
}
