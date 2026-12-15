import { isValidIsoDate } from "../dates.js";
import type { ParsedRow } from "../schemas/imports.js";
import { parseStatementAmount } from "./amount.js";
import { isBalanceLine, normalizeText, sanitizeText } from "./text.js";

export interface CsvMapping { date: number; description: number; amount: number | null; debit: number | null; credit: number | null }
export interface CsvTable { header: string[] | null; rows: string[][]; separator: ";" | "," | "\t"; preamble: string[] }

const SEPARATORS = [";", ",", "\t"] as const;
const DATE = /^(\d{2})\/(\d{2})\/(\d{4}|\d{2})$/;

/** Registros de um texto delimitado: aspas, "" como escape, quebra de linha dentro de aspas. Linear. */
function parseRecords(text: string, sep: string): string[][] {
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  const endRecord = () => {
    record.push(field);
    field = "";
    if (record.length > 1 || record[0] !== "") records.push(record);
    record = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"' && field.trim() === "") { field = ""; quoted = true; }
    else if (c === sep) { record.push(field); field = ""; }
    else if (c === "\n") endRecord();
    else if (c !== "\r") field += c;
  }
  if (field !== "" || record.length) endRecord();
  return records;
}

const isDate = (v: string) => DATE.test(v.trim());

function score(records: string[][]): number {
  const counts = new Map<number, number>();
  for (const r of records.slice(0, 200)) if (r.length >= 2 && r.some(isDate)) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
  return Math.max(0, ...counts.values());
}

/** Separador, início da tabela (primeira linha com data seguida de linhas iguais), cabeçalho e preâmbulo. */
export function readCsvTable(text: string): CsvTable {
  const clean = text.replace(/^\uFEFF/, "");
  let best: { sep: CsvTable["separator"]; records: string[][]; s: number } | null = null;
  for (const sep of SEPARATORS) {
    const records = parseRecords(clean, sep);
    const s = score(records);
    if (!best || s > best.s) best = { sep, records, s };
  }
  const { sep, records } = best!;
  const start = records.findIndex(
    (r, i) => r.some(isDate) && (i + 1 >= records.length || records[i + 1]!.length === r.length),
  );
  if (start < 0) return { header: null, rows: records, separator: sep, preamble: [] };
  const width = records[start]!.length;
  const prev = records[start - 1];
  const header = prev && prev.length === width && !prev.some(isDate) ? prev.map((h) => sanitizeText(h)) : null;
  const preamble = records.slice(0, header ? start - 1 : start).map((r) => r.join(sep));
  const rows = records.slice(start).filter((r) => r.length === width);
  // colunas vazias em todas as linhas (ex.: ";" final do TXT do Itaú) saem
  const keep = [...Array(width).keys()].filter((c) => rows.some((r) => r[c]!.trim() !== ""));
  return {
    header: header ? keep.map((c) => header[c]!) : null,
    rows: rows.map((r) => keep.map((c) => r[c]!)),
    separator: sep,
    preamble,
  };
}

const share = (rows: string[][], col: number, ok: (v: string) => boolean, nonEmptyOnly = false) => {
  const vals = rows.map((r) => r[col]!.trim()).filter((v) => !nonEmptyOnly || v !== "");
  return vals.length ? vals.filter(ok).length / vals.length : 0;
};

/** Descobre as colunas pelo conteúdo; o cabeçalho é só pista. `null` se não der. */
export function detectCsvMapping(table: CsvTable): CsvMapping | null {
  const { rows, header } = table;
  if (!rows.length) return null;
  const width = rows[0]!.length;
  const cols = [...Array(width).keys()];
  const h = (c: number) => normalizeText(header?.[c] ?? "");
  const date = cols.find((c) => share(rows, c, isDate) >= 0.8);
  if (date === undefined) return null;
  const numeric = cols.filter(
    (c) => c !== date && !h(c).includes("SALDO") && rows.some((r) => r[c]!.trim() !== "") &&
      share(rows, c, (v) => parseStatementAmount(v) !== null, true) >= 0.8,
  );
  let amount: number | null = null;
  let debit: number | null = null;
  let credit: number | null = null;
  const d = numeric.find((c) => h(c).includes("DEBITO"));
  const k = numeric.find((c) => h(c).includes("CREDITO"));
  if (d !== undefined && k !== undefined) { debit = d; credit = k; }
  else if (numeric.length === 2 && rows.every((r) => (r[numeric[0]!]!.trim() === "") !== (r[numeric[1]!]!.trim() === ""))) {
    [debit, credit] = numeric as [number, number];
  } else {
    amount = numeric.find((c) => h(c).includes("VALOR")) ?? numeric[0] ?? null;
  }
  if (amount === null && debit === null) return null;
  const used = new Set([date, amount, debit, credit]);
  const text = cols.filter((c) => !used.has(c) && !numeric.includes(c) && !h(c).includes("SALDO"));
  if (!text.length) return null;
  const distinct = (c: number) => new Set(rows.map((r) => r[c]!.trim())).size;
  const description = text.reduce((a, b) => (distinct(b) > distinct(a) ? b : a));
  return { date, description, amount, debit, credit };
}

function toIso(v: string): string | null {
  const m = DATE.exec(v.trim());
  if (!m) return null;
  const year = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
  const iso = `${year}-${m[2]}-${m[1]}`;
  return isValidIsoDate(iso) ? iso : null;
}

function pairCents(debit: string, credit: string): number | null {
  const d = parseStatementAmount(debit);
  if (d !== null) return -Math.abs(d);
  const c = parseStatementAmount(credit);
  return c !== null ? Math.abs(c) : null;
}

/** Linhas da tabela → ParsedRow; saldos, vazios e inválidos contam em `skipped`. */
export function csvToRows(table: CsvTable, m: CsvMapping): { rows: ParsedRow[]; skipped: number } {
  const rows: ParsedRow[] = [];
  let skipped = 0;
  for (const r of table.rows) {
    const occurredOn = toIso(r[m.date]!);
    const description = sanitizeText(r[m.description] ?? "");
    const cents = m.amount !== null ? parseStatementAmount(r[m.amount]!) : pairCents(r[m.debit!]!, r[m.credit!]!);
    if (!occurredOn || !description || isBalanceLine(description) || cents === null) {
      skipped += 1;
      continue;
    }
    rows.push({
      occurredOn, description: description.slice(0, 500), amountCents: Math.abs(cents),
      type: cents < 0 ? "expense" : "income", externalId: null, origin: "csv",
    });
  }
  return { rows, skipped };
}
