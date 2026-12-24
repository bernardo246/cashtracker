import { describe, expect, it } from "vitest";
import { formatPct } from "./format";

describe("formatPct", () => {
  it("arredonda para inteiro e não mostra 0% para o que existe", () => {
    expect(formatPct(0.475)).toBe("48%");
    expect(formatPct(1)).toBe("100%");
    expect(formatPct(0.002)).toBe("<1%");
    expect(formatPct(0)).toBe("0%");
  });
});
