import { describe, expect, it } from "vitest";
import { OFX_CREDIT_CARD, OFX_F1_CLOSED_TAGS, OFX_F2_SGML } from "./fixtures/ofx.js";
import { parseOfx } from "./ofx.js";

describe("parseOfx", () => {
  it("F1: 3 linhas, PAYMENT negativo vira expense, MEMO como descrição, NAME e LEDGERBAL ignorados", () => {
    const { rows, skipped } = parseOfx(OFX_F1_CLOSED_TAGS);
    expect(skipped).toBe(0);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({
      occurredOn: "2026-10-27",
      description: 'Compra no debito: "No estabelecimento PADARIA BOM PAO CIDADE SP"',
      amountCents: 12345, type: "expense", externalId: "000000000001", origin: "ofx",
    });
    expect(rows[1]).toMatchObject({ amountCents: 50000, type: "income" });
  });

  it("F2: data 2026-12-02 a partir de DTPOSTED com fuso e vírgula decimal", () => {
    const { rows } = parseOfx(OFX_F2_SGML);
    expect(rows[0]).toMatchObject({ occurredOn: "2026-12-02", amountCents: 123456, type: "income", externalId: "10000000002" });
    expect(rows[1]).toMatchObject({ occurredOn: "2026-12-04", amountCents: 8990, type: "expense" });
  });

  it("F2: SALDO ANTERIOR, SALDO TOTAL DISPONÍVEL DIA e valor 0 não viram linha", () => {
    const { rows, skipped } = parseOfx(OFX_F2_SGML);
    expect(rows).toHaveLength(2);
    expect(skipped).toBe(3);
  });

  it("cartão de crédito (CCSTMTRS) é lido", () => {
    const { rows } = parseOfx(OFX_CREDIT_CARD);
    expect(rows.map((r) => [r.type, r.amountCents])).toEqual([["expense", 5990], ["income", 2000]]);
  });

  it("texto que não é OFX não gera linhas", () => {
    expect(parseOfx("qualquer coisa").rows).toEqual([]);
  });
});
