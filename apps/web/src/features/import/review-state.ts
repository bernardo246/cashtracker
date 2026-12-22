import type { ImportSuggestResponse, ParsedRow, SuggestionSource } from "@cash/shared";
import type { StatedTotals, TypeFilter } from "./process-file";

export interface ReviewRow extends ParsedRow {
  key: number;
  categoryId: string;
  source: SuggestionSource;
  duplicate: boolean;
  transfer: boolean;
  included: boolean;
}

/** Linhas da revisão: duplicados e transferências/fatura começam desmarcados (spec §6 e §6.1). */
export function buildReviewRows(rows: ParsedRow[], s: ImportSuggestResponse): ReviewRow[] {
  const byIndex = new Map(s.rows.map((r) => [r.index, r]));
  return rows.map((row, key) => {
    const { categoryId, source, duplicate, transfer } = byIndex.get(key)!;
    return { ...row, key, categoryId, source, duplicate, transfer, included: !duplicate && !transfer };
  });
}

/** Totais de TODAS as linhas (para conferir com o extrato); `selected` conta só as marcadas. */
export function summarize(rows: ReviewRow[]) {
  const sum = (type: ParsedRow["type"]) => rows.reduce((a, r) => (r.type === type ? a + r.amountCents : a), 0);
  return {
    total: rows.length,
    duplicates: rows.filter((r) => r.duplicate).length,
    transfers: rows.filter((r) => r.transfer).length,
    expenseCents: sum("expense"),
    incomeCents: sum("income"),
    selected: rows.filter((r) => r.included).length,
  };
}

/** Total declarado no PDF − soma extraída. `null` = bate, não declarado ou tipo fora do filtro. */
export function totalsDiff(stated: StatedTotals, sum: { expenseCents: number; incomeCents: number }, filter: TypeFilter) {
  const diff = (declared: number | undefined, got: number, shown: boolean) =>
    shown && declared !== undefined && declared !== got ? declared - got : null;
  return {
    expense: diff(stated.expenseCents, sum.expenseCents, filter !== "income"),
    income: diff(stated.incomeCents, sum.incomeCents, filter !== "expense"),
  };
}
