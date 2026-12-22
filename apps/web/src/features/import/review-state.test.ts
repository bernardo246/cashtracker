import type { ImportSuggestion, ParsedRow } from "@cash/shared";
import { describe, expect, it } from "vitest";
import { buildReviewRows, summarize, totalsDiff } from "./review-state";

const row = (o: Partial<ParsedRow> = {}): ParsedRow => ({
  occurredOn: "2026-11-03", description: "LOJA", amountCents: 1000, type: "expense", externalId: null, origin: "ofx", ...o,
});
const sug = (index: number, o: Partial<ImportSuggestion> = {}): ImportSuggestion => ({
  index, categoryId: `c${index}`, source: "ia", duplicate: false, transfer: false, ...o,
});

describe("buildReviewRows", () => {
  it("duplicado e transferência começam desmarcados", () => {
    const rows = buildReviewRows([row(), row(), row()], {
      aiFailed: false, rows: [sug(0), sug(1, { duplicate: true }), sug(2, { transfer: true })],
    });
    expect(rows.map((r) => r.included)).toEqual([true, false, false]);
  });

  it("casa a sugestão pelo index, não pela posição na resposta", () => {
    const rows = buildReviewRows([row({ description: "A" }), row({ description: "B" })], { aiFailed: false, rows: [sug(1), sug(0)] });
    expect(rows.map((r) => [r.description, r.categoryId])).toEqual([["A", "c0"], ["B", "c1"]]);
  });
});

describe("summarize", () => {
  it("summarize soma todas as linhas", () => {
    const rows = buildReviewRows([row({ amountCents: 1000 }), row({ amountCents: 500 }), row({ type: "income", amountCents: 700 })], {
      aiFailed: false, rows: [sug(0), sug(1, { duplicate: true }), sug(2, { transfer: true })],
    });
    expect(summarize(rows)).toEqual({ total: 3, duplicates: 1, transfers: 1, expenseCents: 1500, incomeCents: 700, selected: 1 });
  });
});

describe("totalsDiff", () => {
  const sum = { expenseCents: 1000, incomeCents: 0 };
  it("diferença entre o total declarado e o extraído; igual ou ausente → nada", () => {
    expect(totalsDiff({ expenseCents: 2000 }, sum, "all")).toEqual({ expense: 1000, income: null });
    expect(totalsDiff({ expenseCents: 1000 }, sum, "all")).toEqual({ expense: null, income: null });
    expect(totalsDiff({}, sum, "all")).toEqual({ expense: null, income: null });
  });
  it("tipo que o filtro deixou de fora não acusa diferença", () => {
    expect(totalsDiff({ expenseCents: 1000, incomeCents: 9000 }, sum, "expense")).toEqual({ expense: null, income: null });
  });
});
