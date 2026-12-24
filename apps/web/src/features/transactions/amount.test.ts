import { MAX_AMOUNT_CENTS } from "@cash/shared";
import { describe, expect, it } from "vitest";
import { centsToInput, digitsToCents } from "./amount";

describe("digitsToCents", () => {
  it("lê só os dígitos, da direita para a esquerda", () => {
    expect(digitsToCents("4", 0)).toBe(4);
    expect(digitsToCents("0,045", 4)).toBe(45);
    expect(digitsToCents("45,90", 0)).toBe(4590);
    expect(digitsToCents("1.234,567", 123456)).toBe(1234567);
  });
  it("apagar tira o último dígito, até zerar", () => {
    expect(digitsToCents("45,9", 4590)).toBe(459);
    expect(digitsToCents("0,0", 4)).toBe(0);
    expect(digitsToCents("", 4)).toBe(0);
  });
  it("acima do limite mantém o valor anterior", () => {
    expect(digitsToCents("9999999999999", 500)).toBe(500);
    expect(digitsToCents(String(MAX_AMOUNT_CENTS), 500)).toBe(MAX_AMOUNT_CENTS);
    expect(digitsToCents(String(MAX_AMOUNT_CENTS + 1), 500)).toBe(500);
  });
});

describe("centsToInput", () => {
  it("formata em pt-BR e deixa vazio quando é zero", () => {
    expect(centsToInput(0)).toBe("");
    expect(centsToInput(5)).toBe("0,05");
    expect(centsToInput(123456)).toBe("1.234,56");
    expect(centsToInput(MAX_AMOUNT_CENTS)).toBe("1.000.000.000,00");
  });
});
