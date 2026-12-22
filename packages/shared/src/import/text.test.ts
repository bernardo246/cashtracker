import { describe, expect, it } from "vitest";
import { isBalanceLine, normalizeText, sanitizeText } from "./text.js";

describe("normalizeText", () => {
  it("maiúsculas, sem acento e espaços colapsados", () => {
    expect(normalizeText(" Pão  de Açúcar ")).toBe("PAO DE ACUCAR");
  });
});

describe("isBalanceLine", () => {
  it.each(["SALDO ANTERIOR", "SALDO TOTAL DISPONÍVEL DIA", "Saldo do dia", "saldo final"])("%s é saldo", (d) =>
    expect(isBalanceLine(d)).toBe(true));
  it.each(["PIX SALDOMAR LTDA", "IFOOD *PIZZARIA"])("%s não é saldo", (d) => expect(isBalanceLine(d)).toBe(false));
});

describe("sanitizeText", () => {
  it("S4: NUL, controles, bidi e largura zero são removidos", () => {
    expect(sanitizeText("a\u0000b\u202Ec\u200Bd\te")).toBe("abcd e");
    expect(sanitizeText("x\u0085y\uFEFFz\u2066w")).toBe("xyzw");
    expect(sanitizeText("linha 1\nlinha 2")).toBe("linha 1 linha 2");
  });
});
