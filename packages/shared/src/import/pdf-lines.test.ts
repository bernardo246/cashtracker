import { describe, expect, it } from "vitest";
import { bestOf3 } from "./fixtures/timing.js";
import { parsePdfLines, reconstructLines, type PdfTextItem } from "./pdf-lines.js";

const item = (str: string, x: number, y: number, width: number, page = 1): PdfTextItem => ({ str, x, y, width, page });

describe("reconstructLines", () => {
  it("junta pedaços de número quebrados por kerning", () => {
    expect(reconstructLines([item("1", 100, 500, 5), item(".234", 105.3, 500, 20), item(",56", 125.5, 500.5, 12)]))
      .toEqual(["1.234,56"]);
  });
  it("ordena por página, de cima para baixo e da esquerda para a direita, com espaço nos vãos", () => {
    const lines = reconstructLines([
      item("PADARIA", 60, 480, 40), item("03/11", 10, 480, 25), item("48,90", 200, 480, 25),
      item("Título", 10, 700, 30), item("depois", 10, 700, 30, 2),
    ]);
    expect(lines).toEqual(["Título", "03/11 PADARIA 48,90", "depois"]);
  });
  it("ignora itens vazios", () => {
    expect(reconstructLines([item("", 10, 10, 0), item("A", 20, 10, 5)])).toEqual(["A"]);
  });
});

const NOV = { from: "2026-11-01", to: "2026-11-30" };
const DEZ = { from: "2026-12-01", to: "2026-12-31" };

describe("parsePdfLines", () => {
  it("linha com data, descrição, valor e saldo usa o primeiro valor", () => {
    const { rows } = parsePdfLines(["03/11/2026 PADARIA BOM PAO -48,90 1.000,00"], NOV);
    expect(rows).toEqual([{
      occurredOn: "2026-11-03", description: "PADARIA BOM PAO", amountCents: 4890, type: "expense", externalId: null, origin: "pdf",
    }]);
  });
  it("cabeçalho de dia por extenso define a data das linhas seguintes", () => {
    const { rows } = parsePdfLines(["8 de dezembro de 2026 Saldo do dia: R$ 1.050,00", "Pix enviado: Fulano -R$ 50,00 R$ 1.000,00"], DEZ);
    expect(rows).toEqual([{
      occurredOn: "2026-12-08", description: "Pix enviado: Fulano", amountCents: 5000, type: "expense", externalId: null, origin: "pdf",
    }]);
  });
  it("cabeçalho de dia numérico também vale", () => {
    expect(parsePdfLines(["05/11/2026", "TED RECEBIDA 100,00"], NOV).rows[0]).toMatchObject({ occurredOn: "2026-11-05", type: "income" });
  });
  it("descrição em duas linhas é unida", () => {
    const { rows } = parsePdfLines(["03/11 PIX RECEBIDO 150,00 C", "DE FULANO EXEMPLO"], NOV);
    expect(rows[0]).toMatchObject({ description: "PIX RECEBIDO DE FULANO EXEMPLO", amountCents: 15000, type: "income" });
  });
  it("SALDO DO DIA é pulado", () => {
    const r = parsePdfLines(["03/11 SALDO DO DIA 1.234,56", "03/11 PADARIA 10,00 D"], NOV);
    expect(r.rows).toHaveLength(1);
    expect(r.skipped).toBe(1);
  });
  it("linha com valor fora do padrão vira candidata", () => {
    const r = parsePdfLines(["PADARIA SEM DATA 48,90"], NOV);
    expect(r.rows).toEqual([]);
    expect(r.candidates).toEqual(["PADARIA SEM DATA 48,90"]);
  });
  it("Total de saídas preenche statedTotals e não vira linha", () => {
    const r = parsePdfLines(["03/11 PADARIA -10,00", "Total de saídas -R$ 10,00", "Total de entradas R$ 0,00"], NOV);
    expect(r.rows).toHaveLength(1);
    expect(r.candidates).toEqual([]);
    expect(r.statedTotals).toEqual({ expenseCents: 1000 });
  });
  it("data fora do período não vira linha e vira candidata", () => {
    expect(parsePdfLines(["03/02/2026 PADARIA -10,00"], NOV).candidates).toHaveLength(1);
  });
  it("S6: parsePdfLines com linha de 10.000 '9.' termina em menos de 50 ms", () => {
    expect(bestOf3(() => parsePdfLines(["9.".repeat(5000), "03/11 " + "9,".repeat(5000)], NOV))).toBeLessThan(50);
  });
});

describe("parsePdfLines: layouts reais (sintéticos com a forma mascarada)", () => {
  it("F6 (Inter): descrição acima e abaixo da linha só com data e valores", () => {
    const r = parsePdfLines([
      "Data Descrição Valor Saldo",
      "Segunda, 1 de dezembro",
      "Pix recebido",
      "01/12/2026 R$ 1.500,00 R$ 2.500,00",
      "De Beltrano Exemplo",
      "Debito aut. fatura cartao final",
      "02/12/2026 -R$ 1.234,56 R$ 1.265,44",
      "Banco Exemplo (bx)",
      "Terça, 2 de dezembro",
      "03/12/2026 Rendimento aplicacao automatica R$ 0,50 R$ 1.265,94",
      "1/2",
    ], DEZ);
    expect(r.rows.map((x) => [x.occurredOn, x.description, x.type, x.amountCents])).toEqual([
      ["2026-12-01", "Pix recebido De Beltrano Exemplo", "income", 150000],
      ["2026-12-02", "Debito aut. fatura cartao final Banco Exemplo (bx)", "expense", 123456],
      ["2026-12-03", "Rendimento aplicacao automatica", "income", 50],
    ]);
    expect(r.candidates).toEqual([]);
  });

  it("F4 (Itaú): pedaços da razão social antes e depois da linha do movimento", () => {
    const r = parsePdfLines([
      "Data Lançamentos Razão Social CNPJ/CPF Valor (R$) Saldo (R$)",
      "01/12/2026 SALDO ANTERIOR 100,00",
      "EMPRESA UM",
      "02/12/2026 PIX RECEBIDO 12.345.678/0001-90 1.234,56",
      "LIMITADA",
      "EMPRESA DOIS",
      "03/12/2026 PIX RECEBIDO 98.765.432/0001-10 2.000,00",
      "SA",
      "08/12/2026 SALDO TOTAL DISPONÍVEL DIA 3.334,56",
    ], DEZ);
    expect(r.rows.map((x) => x.description)).toEqual([
      "EMPRESA UM PIX RECEBIDO 12.345.678/0001-90 LIMITADA",
      "EMPRESA DOIS PIX RECEBIDO 98.765.432/0001-10 SA",
    ]);
    expect(r.skipped).toBe(2);
  });

  it("linha só com valores (resumo do topo) não vira candidata", () => {
    const r = parsePdfLines(["Saldo anterior Entradas Saídas Saldo final", "R$ 100,00 R$ 2.000,00 R$ 500,00 R$ 1.600,00"], DEZ);
    expect(r.candidates).toEqual([]);
    expect(r.rows).toEqual([]);
  });

  it("linha de data e valores sem nenhum texto por perto vira candidata", () => {
    expect(parsePdfLines(["Data Descrição Valor Saldo", "01/12/2026 R$ 10,00 R$ 20,00", "1/2"], DEZ).candidates)
      .toEqual(["01/12/2026 R$ 10,00 R$ 20,00"]);
  });
});

it("dados do cabeçalho logo acima do primeiro movimento não entram na descrição dele", () => {
  for (const header of ["Período: 01/12/2026 a 07/12/2026", "Nome: Fulana Exemplo", "Agência: 0001 | Conta: 12345-6", "CPF: 123.456.789-09"]) {
    expect(parsePdfLines([header, "03/12/2026 PADARIA -10,00"], DEZ).rows[0]!.description, header).toBe("PADARIA");
  }
  // pedaço legítimo de descrição que só começa com uma dessas palavras continua valendo
  expect(parsePdfLines(["CONTA DE LUZ", "03/12/2026 PAGAMENTO -10,00"], DEZ).rows[0]!.description).toBe("CONTA DE LUZ PAGAMENTO");
});
