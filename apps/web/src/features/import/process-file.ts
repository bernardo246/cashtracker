import {
  buildExtractPayload, csvToRows, decodeStatementBytes, detectCsvMapping, findPeriod, MAX_IMPORT_ROWS, MAX_PDF_LINE_LENGTH, MAX_PDF_LINES, parseOfx, parsePdfLines, readCsvTable,
  type CsvMapping, type CsvTable, type ImportSuggestResponse, type ParsedRow,
} from "@cash/shared";
import { PdfPasswordError, PdfTooLargeError, readPdfText } from "./read-pdf";

export type TypeFilter = "all" | "expense" | "income";
export type ImportFormat = "ofx" | "csv" | "pdf";
export type Period = { from: string; to: string };
export type StatedTotals = { expenseCents?: number; incomeCents?: number };

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export type ProcessResult =
  | { kind: "rows"; format: ImportFormat; rows: ParsedRow[]; skipped: number; candidates: string[]; period: Period | null; statedTotals: StatedTotals }
  | { kind: "needs-mapping"; table: CsvTable }
  | { kind: "needs-password"; incorrect: boolean }
  | { kind: "needs-period" }
  | { kind: "error"; message: string };

/** Resultado pronto para a revisão. Vive só em memória (S7). */
export interface ProcessedImport {
  fileName: string;
  format: ImportFormat;
  typeFilter: TypeFilter;
  rows: ParsedRow[];
  suggestion: ImportSuggestResponse;
  skipped: number;
  statedTotals: StatedTotals;
}

export const MESSAGES = {
  tooBig: "Arquivo maior que 5 MB.",
  format: "Formato não suportado. Use OFX, CSV, TXT ou PDF.",
  content: "O conteúdo do arquivo não corresponde ao formato.",
  pdfTooLarge: "Este PDF é grande demais para importar.",
  pdfImage: "Este PDF é uma imagem e não pode ser lido. Use o OFX ou o CSV do banco.",
  empty: "Não encontramos movimentações neste arquivo. Tente o OFX ou o CSV do banco.",
  tooMany: "O extrato tem mais de 1.000 movimentações. Exporte um período menor.",
} as const;

const error = (message: string): ProcessResult => ({ kind: "error", message });

function formatOf(name: string): ImportFormat | null {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "ofx") return "ofx";
  if (ext === "csv" || ext === "txt") return "csv";
  if (ext === "pdf") return "pdf";
  return null;
}

/** S6: o conteúdo precisa combinar com a extensão. */
function contentMatches(format: ImportFormat, bytes: Uint8Array): boolean {
  if (format === "pdf") return new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-";
  if (format === "ofx") return /OFXHEADER|<OFX>/i.test(new TextDecoder("latin1").decode(bytes.subarray(0, 1024)));
  return !bytes.includes(0);
}

const rangeOf = (rows: ParsedRow[]): Period | null => {
  if (!rows.length) return null;
  const d = rows.map((r) => r.occurredOn).sort();
  return { from: d[0]!, to: d[d.length - 1]! };
};

/** Lê o arquivo NO NAVEGADOR (nada sai do aparelho) e devolve as linhas ou o que falta para ler. */
export async function processFile(
  file: File, opts: { password?: string; period?: Period; mapping?: CsvMapping },
): Promise<ProcessResult> {
  if (file.size > MAX_FILE_BYTES) return error(MESSAGES.tooBig);
  const format = formatOf(file.name);
  if (!format) return error(MESSAGES.format);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!contentMatches(format, bytes)) return error(MESSAGES.content);

  let rows: ParsedRow[];
  let skipped: number;
  let period: Period | null;
  let candidates: string[] = [];
  let statedTotals: StatedTotals = {};

  if (format === "ofx") {
    ({ rows, skipped } = parseOfx(decodeStatementBytes(bytes)));
    period = findPeriod(file.name) ?? rangeOf(rows);
  } else if (format === "csv") {
    const table = readCsvTable(decodeStatementBytes(bytes));
    const mapping = opts.mapping ?? detectCsvMapping(table);
    if (!mapping) return { kind: "needs-mapping", table };
    ({ rows, skipped } = csvToRows(table, mapping));
    period = findPeriod(`${file.name}\n${table.preamble.join("\n")}`) ?? rangeOf(rows);
  } else {
    let read: Awaited<ReturnType<typeof readPdfText>>;
    try {
      read = await readPdfText(bytes, opts.password);
    } catch (err) {
      if (err instanceof PdfPasswordError) return { kind: "needs-password", incorrect: err.incorrect };
      if (err instanceof PdfTooLargeError) return error(MESSAGES.pdfTooLarge);
      throw err;
    }
    if (!read.hasText) return error(MESSAGES.pdfImage);
    period = opts.period ?? findPeriod(`${file.name}\n${read.lines.join("\n")}`);
    if (!period) return { kind: "needs-period" };
    ({ rows, skipped, candidates, statedTotals } = parsePdfLines(read.lines, period));
  }

  if (!rows.length && !candidates.length) return error(MESSAGES.empty);
  if (rows.length > MAX_IMPORT_ROWS) return error(MESSAGES.tooMany);
  return { kind: "rows", format, rows, skipped, candidates, period, statedTotals };
}

export function applyTypeFilter(rows: ParsedRow[], filter: TypeFilter): ParsedRow[] {
  return filter === "all" ? rows : rows.filter((r) => r.type === filter);
}

/** Candidatas de PDF perdem dados pessoais e saldos ainda no navegador. O que passa dos limites da API fica de fora. */
export function redactCandidates(lines: string[]): string[] {
  return buildExtractPayload(lines).data.lines.map((l) => l.text).filter((l) => l.length <= MAX_PDF_LINE_LENGTH).slice(0, MAX_PDF_LINES);
}
