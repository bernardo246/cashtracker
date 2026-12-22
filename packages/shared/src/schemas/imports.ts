import { z } from "zod";
import { isValidIsoDate } from "../dates.js";
import { sanitizeText } from "../import/text.js";
import { MAX_AMOUNT_CENTS } from "../money.js";
import { transactionTypeSchema } from "./categories.js";

export const MAX_IMPORT_ROWS = 1000;
export const MAX_PDF_LINES = 2000;
export const MAX_PDF_LINE_LENGTH = 300;
export const MAX_SOURCE_DESCRIPTION = 500;

const dateSchema = z.string().refine(isValidIsoDate, { message: "Data inválida (use AAAA-MM-DD)" });
const formatSchema = z.enum(["ofx", "csv", "pdf"]);
/** Texto de terceiros: saneado antes de validar o tamanho (S4). */
const cleanText = (max: number) => z.string().transform(sanitizeText).pipe(z.string().min(1).max(max));
const baseName = (s: string) => s.split(/[/\\]/).pop() ?? "";

export const parsedRowSchema = z.strictObject({
  occurredOn: dateSchema,
  description: cleanText(MAX_SOURCE_DESCRIPTION),
  amountCents: z.number().int().min(1).max(MAX_AMOUNT_CENTS),
  type: transactionTypeSchema,
  externalId: z.string().min(1).max(255).nullable(),
  origin: z.enum(["ofx", "csv", "pdf", "pdf-ai"]),
});
export type ParsedRow = z.infer<typeof parsedRowSchema>;

export const importSuggestInput = z.strictObject({
  rows: z.array(parsedRowSchema).min(1).max(MAX_IMPORT_ROWS),
});
export type ImportSuggestInput = z.infer<typeof importSuggestInput>;

export type SuggestionSource = "historico" | "regra" | "ia" | "padrao";
export interface ImportSuggestion {
  index: number;
  categoryId: string;
  source: SuggestionSource;
  duplicate: boolean;
  /** Extensão da spec §8, necessária para a §6.1. */
  transfer: boolean;
}
export interface ImportSuggestResponse {
  rows: ImportSuggestion[];
  aiFailed: boolean;
}

export const importPdfExtractInput = z
  .strictObject({
    lines: z.array(z.string().min(1).max(MAX_PDF_LINE_LENGTH)).min(1).max(MAX_PDF_LINES),
    periodFrom: dateSchema,
    periodTo: dateSchema,
  })
  .refine((v) => v.periodFrom <= v.periodTo, { message: "Período inválido", path: ["periodTo"] });
export type ImportPdfExtractInput = z.infer<typeof importPdfExtractInput>;

export const importCommitInput = z.strictObject({
  fileName: z.string().transform((s) => baseName(sanitizeText(s))).pipe(z.string().min(1).max(255)),
  format: formatSchema,
  typeFilter: z.enum(["all", "expense", "income"]),
  rows: z.array(parsedRowSchema.extend({ categoryId: z.uuid() })).min(1).max(MAX_IMPORT_ROWS),
});
export type ImportCommitInput = z.infer<typeof importCommitInput>;
export interface ImportCommitResponse {
  importId: string;
  created: number;
}

export interface ImportDto {
  id: string;
  fileName: string;
  format: "ofx" | "csv" | "pdf";
  createdAt: string;
  rowCount: number;
  remaining: number;
  edited: number;
}
