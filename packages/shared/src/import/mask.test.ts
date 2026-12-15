import { expect, it } from "vitest";
import { maskStatementText } from "./mask.js";

it("troca dígitos por 9 e letras fora da lista por X/x", () => {
  expect(maskStatementText("PIX RECEBIDO Fulano 123.456,78")).toBe("PIX RECEBIDO Xxxxxx 999.999,99");
});

it("preserva tags OFX e palavras de cabeçalho", () => {
  expect(maskStatementText("<MEMO>SALDO ANTERIOR</MEMO>")).toBe("<MEMO>SALDO ANTERIOR</MEMO>");
  expect(maskStatementText("Data;Descrição;Valor;Saldo")).toBe("Data;Descrição;Valor;Saldo");
  expect(maskStatementText("João X99/99")).toBe("Xxxx X99/99");
});
