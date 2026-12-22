import { describe, expect, it } from "vitest";
import { AMOUNT_TOKEN, parseStatementAmount } from "./amount.js";

describe("parseStatementAmount", () => {
  it.each([
    ["48,90", 4890], ["-48,90", -4890], ["- 48,90", -4890], ["−48,90", -4890], ["1.234,56", 123456],
    ["R$ 1.234,56", 123456], ["-R$ 50,00", -5000], ["48,90 D", -4890], ["48,90 C", 4890], ["9999,99", 999999],
  ])("parseStatementAmount(%s) = %i", (t, c) => expect(parseStatementAmount(t)).toBe(c));

  it.each(["2026", "0,00", "abc", "1.000.000.000,01"])("parseStatementAmount(%s) = null", (t) =>
    expect(parseStatementAmount(t)).toBeNull());
});

describe("AMOUNT_TOKEN", () => {
  it("acha os valores dentro de uma linha", () => {
    const found = "03/11 PADARIA -R$ 48,90 R$ 1.234,56".match(AMOUNT_TOKEN);
    expect(found?.map((t) => parseStatementAmount(t))).toEqual([-4890, 123456]);
  });
  it("não confunde data com valor", () => {
    expect("03/11/2026 PADARIA".match(AMOUNT_TOKEN)).toBeNull();
  });
});
