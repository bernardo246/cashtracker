import { expect, it } from "vitest";
import { isTransferLike } from "./transfer.js";

it("detecta transferência, fatura e investimento; nome só com 2+ tokens", () => {
  expect(isTransferLike("TRANSF ENTRE CONTAS 0001", "Ana Souza")).toBe(true);
  expect(isTransferLike("Pagamento fatura cartão", "Ana Souza")).toBe(true);
  expect(isTransferLike('Aplicacao: "CDB BANCO X S A"', "Ana Souza")).toBe(true);
  expect(isTransferLike("PIX ENVIADO ANA M SOUZA", "Ana Souza")).toBe(true);
  expect(isTransferLike("PIX ENVIADO ANA LIMA", "Ana Souza")).toBe(false);
  expect(isTransferLike("PIX ENVIADO ANA LIMA", "Ana")).toBe(false);
  expect(isTransferLike("IFOOD *PIZZARIA", "Ana Souza")).toBe(false);
});

it("débito automático de fatura de cartão (formato do CSV do Inter) é fatura", () => {
  expect(isTransferLike("Debito aut.  fatura cartao final Final 1234", "Ana Souza")).toBe(true);
  expect(isTransferLike("Pagamento fatura do cartao", "Ana Souza")).toBe(true);
  expect(isTransferLike("FATURA LOJA DE ROUPAS", "Ana Souza")).toBe(false);
});
