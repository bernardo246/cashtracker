import { expect, it } from "vitest";
import { redactPersonalData } from "./redact.js";

it("remove CPF, CNPJ, cartão, agência/conta, ids longos e linhas de saldo", () => {
  expect(redactPersonalData("PIX RECEBIDO FULANO 123.456.789-09")).toBe("PIX RECEBIDO FULANO [removido]");
  expect(redactPersonalData("TED EMPRESA X 12.345.678/0001-90")).toBe("TED EMPRESA X [removido]");
  expect(redactPersonalData("COMPRA 4111 1111 1111 1111 LOJA")).toBe("COMPRA [removido] LOJA");
  expect(redactPersonalData("Ag: 1234 | Conta: 98765-4")).toBe("Ag: [removido] | Conta: [removido]");
  expect(redactPersonalData('Pix recebido: "De :12345678-FULANO"')).toBe('Pix recebido: "De :[removido]-FULANO"');
  expect(redactPersonalData("TED 123456,78")).toBe("TED 123456,78");
  expect(redactPersonalData("SALDO TOTAL DISPONÍVEL DIA 1.234,56")).toBe("[removido]");
  expect(redactPersonalData("IFOOD *PIZZARIA 48,90")).toBe("IFOOD *PIZZARIA 48,90");
});

it("CPF sem máscara (11 dígitos) e CNPJ sem máscara (14 dígitos)", () => {
  expect(redactPersonalData("PIX 12345678909 FULANO")).toBe("PIX [removido] FULANO");
  expect(redactPersonalData("TED 12345678000190 EMPRESA")).toBe("TED [removido] EMPRESA");
});

it("remove e-mail e telefone", () => {
  expect(redactPersonalData("PIX PARA fulano.silva+x@gmail.com LOJA")).toBe("PIX PARA [removido] LOJA");
  expect(redactPersonalData("PIX CEL (11) 98765-4321")).toBe("PIX CEL [removido]");
  expect(redactPersonalData("PIX CEL 11 98765-4321")).toBe("PIX CEL [removido]");
  expect(redactPersonalData("TEL 3456-7890 LOJA")).toBe("TEL [removido] LOJA");
  expect(redactPersonalData("PIX +55 11 98765-4321")).toBe("PIX [removido]");
});

it("valores e datas não são confundidos com telefone", () => {
  expect(redactPersonalData("03/11 PADARIA 1.234,56")).toBe("03/11 PADARIA 1.234,56");
  expect(redactPersonalData("COMPRA 12:30 LOJA 99,90")).toBe("COMPRA 12:30 LOJA 99,90");
});
