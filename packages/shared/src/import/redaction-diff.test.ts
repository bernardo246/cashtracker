import { describe, expect, it } from "vitest";
import { redactionDiff } from "./redaction-diff.js";

describe("redactionDiff", () => {
  it("marca o trecho removido e o que entrou no lugar", () => {
    expect(redactionDiff("PIX FULANO 123.456.789-09 LOJA")).toEqual({
      before: "PIX FULANO 123.456.789-09 LOJA",
      after: "PIX FULANO [removido] LOJA",
      changed: true,
      parts: [
        { kind: "same", text: "PIX FULANO " },
        { kind: "removed", text: "123.456.789-09", replacement: "[removido]" },
        { kind: "same", text: " LOJA" },
      ],
    });
  });

  it("vários trechos removidos na mesma linha", () => {
    const d = redactionDiff('Pix recebido: "De :12345678-MARIA" Conta: 98765-4');
    expect(d.parts.filter((p) => p.kind === "removed").map((p) => p.text)).toEqual(["12345678", "98765-4"]);
  });

  it("linha de saldo some inteira", () => {
    expect(redactionDiff("SALDO DO DIA 1.234,56").parts).toEqual([
      { kind: "removed", text: "SALDO DO DIA 1.234,56", replacement: "[removido]" },
    ]);
  });

  it("linha sem dados pessoais não muda", () => {
    expect(redactionDiff("IFOOD *PIZZARIA")).toMatchObject({ changed: false, parts: [{ kind: "same", text: "IFOOD *PIZZARIA" }] });
  });

  it("compara contra o texto já saneado (espaços e invisíveis)", () => {
    expect(redactionDiff("  LOJA   X\u200B ")).toMatchObject({ before: "LOJA X", changed: false });
  });
});
