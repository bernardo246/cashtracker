// Fixtures SINTÉTICAS com a estrutura mascarada dos extratos reais (nenhum dado real).

/** F5 (Inter): BOM, preâmbulo, cabeçalho Data;Descrição;Valor;Saldo, descrições com quebra dentro de aspas. */
export const CSV_F5_PREAMBLE = [
  "\uFEFFExtrato de conta corrente",
  "Nome;Fulana Exemplo",
  "Agência;0001",
  "Conta;12.345678.9",
  "Período do extrato;01/12/2026 a 07/12/2026",
  "",
  "Lançamentos:",
  "Data;Descrição;Valor;Saldo",
  '01/12/2026;"Pix recebido\nDe beltrano exemplo";1500,00;2500,00',
  '02/12/2026;"Debito aut.  fatura cartao final\nFinal 1234";-1.234,56;1265,44',
  '03/12/2026;"Pagamento conta energia em agencia\nAgencia exemplo";-150,00;1115,44',
  '04/12/2026;"Pix enviado\nMercado exemplo de bairro";-89,90;1025,54',
  '05/12/2026;"Saldo do dia";;1025,54',
  '06/12/2026;"Compra no debito\nPadaria exemplo";-25,00;1000,54',
  "",
].join("\n");

/** F3 (Itaú TXT): sem cabeçalho, ";" final, valor sem milhar. */
export const TXT_F3_NO_HEADER = [
  "02/12/2026;PIX RECEBIDO EMPRESA EXEMPLO 12.345.678/0001-90;1234,56;",
  "03/12/2026;PIX RECEBIDO OUTRA EMPRESA 98.765.432/0001-10;2000,00;",
  "05/12/2026;PAG BOLETO CONTA DE AGUA;-99,90;",
  "07/12/2026;TED RECEBIDA CLIENTE EXEMPLO;10000,00;",
  "",
].join("\n");

/** Débito e crédito em colunas separadas, com cabeçalho. */
export const CSV_DEBIT_CREDIT = [
  "Data;Histórico;Débito;Crédito;Saldo",
  "01/11/2026;MERCADO EXEMPLO;120,00;;880,00",
  "02/11/2026;SALARIO EMPRESA;;3000,00;3880,00",
  "03/11/2026;FARMACIA EXEMPLO;45,50;;3834,50",
].join("\n");
