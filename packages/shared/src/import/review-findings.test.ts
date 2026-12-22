// Achados da revisão final (Tarefa 13): formatos que trocavam o sinal, sumiam com linhas ou vazavam dados.
import { describe, expect, it } from "vitest";
import { buildExtractPayload } from "./ai-payload.js";
import { parseStatementAmount } from "./amount.js";
import { csvToRows, detectCsvMapping, readCsvTable } from "./csv.js";
import { parseOfx } from "./ofx.js";
import { parsePdfLines } from "./pdf-lines.js";
import { redactPersonalData } from "./redact.js";

const csv = (text: string) => {
  const t = readCsvTable(text);
  const m = detectCsvMapping(t);
  expect(m, "colunas detectadas").not.toBeNull();
  const r = csvToRows(t, m!);
  return { ...r, signed: r.rows.map((x) => (x.type === "expense" ? -x.amountCents : x.amountCents)) };
};
const NOV = { from: "2026-11-01", to: "2026-11-30" };

describe("sinal do valor", () => {
  it.each([["48,90-", -4890], ["(48,90)", -4890], ["(R$ 1.234,56)", -123456], ["R$ 48,90-", -4890]])("%s é débito", (t, c) =>
    expect(parseStatementAmount(t)).toBe(c));

  it("CSV com coluna D/C: D é saída, C é entrada", () => {
    expect(csv("Data;Desc;Valor;Tipo\n01/11/2026;A;100,00;D\n02/11/2026;B;50,00;C").signed).toEqual([-10000, 5000]);
    expect(csv("Data;Tipo;Desc;Valor\n01/11/2026;Débito;A;100,00\n02/11/2026;Crédito;B;50,00\n03/11/2026;Débito;A;1,00").signed)
      .toEqual([-10000, 5000, -100]);
  });

  it("CSV com menos no fim e parênteses", () => {
    expect(csv("Data;Desc;Valor\n01/11/2026;A;100,00-\n02/11/2026;B;(50,00)\n03/11/2026;C;7,00").signed).toEqual([-10000, -5000, 700]);
  });

  it("PDF com menos no fim e parênteses", () => {
    expect(parsePdfLines(["03/11 LOJA A 48,90-", "04/11 LOJA B (10,00)"], NOV).rows.map((r) => [r.type, r.amountCents, r.description]))
      .toEqual([["expense", 4890, "LOJA A"], ["expense", 1000, "LOJA B"]]);
  });
});

describe("CSV: nada some em silêncio", () => {
  it("linha malformada conta como pulada e não leva as vizinhas junto", () => {
    const r = csv("Data;Desc;Valor\n01/11/2026;A;-1,00\n02/11/2026;B com ; solto;-2,00\n03/11/2026;C;-3,00");
    expect(r.signed).toEqual([-100, -300]);
    expect(r.skipped).toBe(1);
    const first = csv("Data;Desc;Valor\n01/11/2026;A;x;-1,00\n02/11/2026;B;-2,00\n03/11/2026;C;-3,00");
    expect([first.signed, first.skipped]).toEqual([[-200, -300], 1]);
  });

  it("débito/crédito preenchidos com 0,00", () => {
    expect(csv("Data;Hist;Débito;Crédito\n01/11/2026;A;100,00;0,00\n02/11/2026;B;0,00;50,00").signed).toEqual([-10000, 5000]);
  });

  it("ponto decimal (ex.: exportação em inglês)", () => {
    expect(csv("Data,Valor,Descrição\n01/11/2026,-100.50,A\n02/11/2026,50.00,B").signed).toEqual([-10050, 5000]);
    expect(csv('Data,Descrição,Valor\n01/11/2026,A,"-1,234.56"\n02/11/2026,B,50.00').signed).toEqual([-123456, 5000]);
  });

  it("valor sem centavos ou com um dígito na coluna já reconhecida", () => {
    const body = Array.from({ length: 8 }, (_, i) => `0${i + 1}/11/2026;X;1,00`).join("\n");
    const r = csv(`Data;Desc;Valor\n${body}\n10/11/2026;A;50\n11/11/2026;B;-7,5`);
    expect(r.signed.slice(-2)).toEqual([5000, -750]);
  });
});

describe("OFX", () => {
  const one = (amount: string, memo = "LOJA") => parseOfx(`<OFX><STMTTRN><DTPOSTED>20261103<TRNAMT>${amount}<FITID>1<MEMO>${memo}\n</STMTTRN></OFX>`).rows[0];
  it.each([["-1.234,56", 123456], ["-1,234.56", 123456], ["-1234.5600", 123456], ["- 5.00", 500], ["-1234,5", 123450]])(
    "TRNAMT %s", (raw, cents) => expect(one(raw)).toMatchObject({ amountCents: cents, type: "expense" }));
  it("fração de centavo não é arredondada em silêncio", () => expect(one("-1.234567")).toBeUndefined());
  it("entidades viram os caracteres", () => expect(one("-1.00", "JOAO &amp; MARIA &#39;X&#39;")!.description).toBe("JOAO & MARIA 'X'"));
});

it("PDF com ano de dois dígitos", () => {
  expect(parsePdfLines(["03/11/26 LOJA -48,90"], NOV).rows[0]).toMatchObject({ occurredOn: "2026-11-03", description: "LOJA" });
});

describe("remoção de dados: formatos que escapavam", () => {
  it.each([
    "123 456 789 09", "123.456.789 09", "123456789-09", "123.456.789–09", "***.123.456-**", "•••.456.789-••",
    "12.345.678 0001-95", "12345678/0001-95", "12.ABC.345/01DE-35",
    "Conta Corrente 12345-6", "CONTA-CORRENTE: 12345-6", "Conta Poupança 12345-6", "CONTA Nº 12345-6", "C/C Nº 12345-6", "CTA 12345-6",
    "CONTA 12345-X", "AG/CC 1234/12345-6", "AG. 1234 C/C: 12345-6", "TRANSF 12345-6", "1234/12345-6",
    "1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d", "(11) 98765 4321", "11 98765 4321", "98765.4321", "11-98765-4321", "+5511987654321",
    "5123.4567.8901.2345", "5123 **** **** 2345",
  ])("%s", (id) => {
    const out = redactPersonalData(`PIX ${id} LOJA`);
    expect(out).toContain("[removido]");
    expect(out).toMatch(/^PIX .*LOJA$/);
    expect(out.replace(/\[removido\]/g, "")).not.toMatch(/\d/);
  });

  it("CPF colado em vírgula", () => expect(redactPersonalData("PIX 12345678909,10")).toBe("PIX [removido],10"));

  it("saldo no meio da linha sai, o valor do movimento fica", () => {
    expect(redactPersonalData("Pix R$ 50,00 Saldo: R$ 1.234,56")).toBe("Pix R$ 50,00 [removido]");
    expect(redactPersonalData("SDO 1.234,56")).toBe("[removido]");
  });

  it.each(["03/11 PADARIA 48,90 D", "03/11/2026 LOJA -R$ 1.234,56", "TED 123456,78", "LOJA 24H 12:30", "UBER *TRIP 99 POP", "Pagamento conta energia em agencia",
    "POSTO KM 1200", "CEP 01310-100"])("não mexe em: %s", (t) => expect(redactPersonalData(t)).toBe(t));

  it("extração: linha com saldo não vai, e só o primeiro valor segue (os outros são saldo corrente)", () => {
    const { data, dropped } = buildExtractPayload(["Meu saldo R$ 9.876,54", "30/11 PIX JOAO -50,00 1.234,56"]);
    expect(dropped).toBe(1);
    expect(data.lines).toEqual([{ i: 0, text: "30/11 PIX JOAO -50,00 [removido]" }]);
  });

  it("dados da conta sem dois-pontos não grudam na descrição", () => {
    const rows = (l: string[]) => parsePdfLines(l, NOV).rows.map((r) => r.description);
    expect(rows(["Fulano Souza Conta Corrente 12345-6", "08/11 PIX ENVIADO MARIA -50,00"])).toEqual(["PIX ENVIADO MARIA"]);
    expect(rows(["08/11 PIX ENVIADO JOAO -50,00 1.234,56", "Banco X Agência 1234 Conta Corrente 12345-6", "09/11 LOJA -1,00"]))
      .toEqual(["PIX ENVIADO JOAO", "LOJA"]);
  });
});
