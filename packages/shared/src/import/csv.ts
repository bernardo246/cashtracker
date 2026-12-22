import { isValidIsoDate } from "../dates.js";
import type { ParsedRow } from "../schemas/imports.js";
import { looksLikeMoney, parseCellAmount } from "./amount.js";
import { isBalanceLine, normalizeText, sanitizeText } from "./text.js";

export interface CsvMapping { date: number; description: number; amount: number | null; debit: number | null; credit: number | null }
export interface CsvTable { header: string[] | null; rows: string[][]; separator: ";" | "," | "\t"; preamble: string[]; malformed: number }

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
  const start = records.findIndex((r) => r.some(isDate));
  if (start < 0) return { header: null, rows: records, separator: sep, preamble: [], malformed: 0 };
  // largura da tabela = a mais comum entre as linhas com data; as outras com data são malformadas e contam como puladas
  const widths = new Map<number, number>();
  const dated = records.slice(start).filter((r) => r.some(isDate));
  for (const r of dated) widths.set(r.length, (widths.get(r.length) ?? 0) + 1);
  const width = [...widths].reduce((x, y) => (y[1] > x[1] ? y : x))[0];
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
    malformed: dated.filter((r) => r.length !== width).length,
  };
}

const share = (rows: string[][], col: number, ok: (v: string) => boolean, nonEmptyOnly = false) => {
  const vals = rows.map((r) => r[col]!.trim()).filter((v) => !nonEmptyOnly || v !== "");
  return vals.length ? vals.filter(ok).length / vals.length : 0;
};

const SIGNS = new Map([["D", -1], ["DEB", -1], ["DEBITO", -1], ["C", 1], ["CRED", 1], ["CREDITO", 1]]);

/** Coluna separada que diz se o valor é débito ou crédito. Só vale se a coluna de valor não traz sinal próprio. */
function signColumn(rows: string[][], amount: number): number | null {
  if (rows.some((r) => (parseCellAmount(r[amount]!) ?? 0) < 0)) return null;
  const col = [...Array(rows[0]?.length ?? 0).keys()].find((c) => c !== amount && rows.every((r) => SIGNS.has(normalizeText(r[c]!))));
  return col ?? null;
}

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
      share(rows, c, looksLikeMoney, true) >= 0.8,
  );
  let amount: number | null = null;
  let debit: number | null = null;
  let credit: number | null = null;
  const d = numeric.find((c) => h(c).includes("DEBITO"));
  const k = numeric.find((c) => h(c).includes("CREDITO"));
  if (d !== undefined && k !== undefined) { debit = d; credit = k; }
  else if (numeric.length === 2 && rows.every((r) => !parseCellAmount(r[numeric[0]!]!) !== !parseCellAmount(r[numeric[1]!]!))) {
    [debit, credit] = numeric as [number, number];
  } else {
    amount = numeric.find((c) => h(c).includes("VALOR")) ?? numeric[0] ?? null;
  }
  if (amount === null && debit === null) return null;
  const used = new Set([date, amount, debit, credit, amount === null ? null : signColumn(rows, amount)]);
  const text = cols.filter((c) => !used.has(c) && !numeric.includes(c) && !h(c).includes("SALDO"));
  if (!text.length) return null;
  const distinct = (c: number) => new Set(rows.map((r) => r[c]!.trim())).size;
  const description = text.find((c) => /DESCRI|HISTORICO|LANCAMENTO/.test(h(c))) ?? text.reduce((a, b) => (distinct(b) > distinct(a) ? b : a));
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
  const d = parseCellAmount(debit);
  if (d) return -Math.abs(d);
  const c = parseCellAmount(credit);
  return c ? Math.abs(c) : null;
}

/** Linhas da tabela → ParsedRow; saldos, vazios e inválidos contam em `skipped`. */
export function csvToRows(table: CsvTable, m: CsvMapping): { rows: ParsedRow[]; skipped: number } {
  const rows: ParsedRow[] = [];
  let skipped = table.malformed;
  const sign = m.amount === null ? null : signColumn(table.rows, m.amount);
  for (const r of table.rows) {
    const occurredOn = toIso(r[m.date]!);
    const description = sanitizeText(r[m.description] ?? "");
    const raw = m.amount !== null ? parseCellAmount(r[m.amount]!) : pairCents(r[m.debit!]!, r[m.credit!]!);
    const cents = raw && sign !== null ? raw * SIGNS.get(normalizeText(r[sign]!))! : raw;
    if (!occurredOn || !description || isBalanceLine(description) || !cents) {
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
