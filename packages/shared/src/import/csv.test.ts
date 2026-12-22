import { describe, expect, it } from "vitest";
import { csvToRows, detectCsvMapping, readCsvTable } from "./csv.js";
import { CSV_DEBIT_CREDIT, CSV_F5_PREAMBLE, TXT_F3_NO_HEADER } from "./fixtures/csv.js";
import { bestOf3 } from "./fixtures/timing.js";
import { findPeriod } from "./period.js";

const parse = (text: string) => {
  const table = readCsvTable(text);
  const mapping = detectCsvMapping(table);
  return { table, mapping, ...(mapping ? csvToRows(table, mapping) : { rows: [], skipped: 0 }) };
};

describe("CSV/TXT", () => {
  it("F5: header e 5 linhas; descrição com quebra vira espaço", () => {
    const { table, rows } = parse(CSV_F5_PREAMBLE);
    expect(table.separator).toBe(";");
    expect(table.header).toEqual(["Data", "Descrição", "Valor", "Saldo"]);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({
      occurredOn: "2026-12-01", description: "Pix recebido De beltrano exemplo", amountCents: 150000,
      type: "income", externalId: null, origin: "csv",
    });
    expect(rows[1]).toMatchObject({ amountCents: 123456, type: "expense" });
  });

  it("F5: preamble permite findPeriod", () => {
    expect(findPeriod(readCsvTable(CSV_F5_PREAMBLE).preamble.join("\n"))).toEqual({ from: "2026-12-01", to: "2026-12-07" });
  });

  it("Saldo do dia e valor vazio são pulados", () => {
    expect(parse(CSV_F5_PREAMBLE).skipped).toBe(1);
  });

  it("F5: coluna Saldo nunca é escolhida como valor", () => {
    expect(parse(CSV_F5_PREAMBLE).mapping).toEqual({ date: 0, description: 1, amount: 2, debit: null, credit: null });
  });

  it("F3: TXT sem cabeçalho e com ; final: mapping {date:0, description:1, amount:2}", () => {
    const { table, mapping, rows } = parse(TXT_F3_NO_HEADER);
    expect(table.header).toBeNull();
    expect(mapping).toEqual({ date: 0, description: 1, amount: 2, debit: null, credit: null });
    expect(rows.map((r) => [r.type, r.amountCents])).toEqual([
      ["income", 123456], ["income", 200000], ["expense", 9990], ["income", 1000000],
    ]);
  });

  it("débito/crédito por cabeçalho", () => {
    const { mapping, rows } = parse(CSV_DEBIT_CREDIT);
    expect(mapping).toEqual({ date: 0, description: 1, amount: null, debit: 2, credit: 3 });
    expect(rows.map((r) => [r.type, r.amountCents])).toEqual([["expense", 12000], ["income", 300000], ["expense", 4550]]);
  });

  it("detecção impossível devolve null", () => {
    expect(detectCsvMapping(readCsvTable("a;b;c\nd;e;f\ng;h;i"))).toBeNull();
  });

  it("aspas com ; dentro e aspas escapadas", () => {
    const { rows } = parse('01/11/2026;"LOJA; ""CENTRO""";-10,00\n02/11/2026;OUTRA;-5,00');
    expect(rows[0]!.description).toBe('LOJA; "CENTRO"');
  });

  it("S6: readCsvTable com 10.000 aspas abertas termina em menos de 200 ms", () => {
    expect(bestOf3(() => readCsvTable('01/11/2026;"' + '"x'.repeat(5000) + "\n" + "a;".repeat(5000)))).toBeLessThan(200);
  });
});
