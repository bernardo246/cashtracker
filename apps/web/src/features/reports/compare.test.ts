import { describe, expect, it } from "vitest";
import { compare } from "./compare";

const flat = (c: { text: string; suffix: string }) => (c.text + c.suffix).replace(/\s/g, " ");

describe("compare", () => {
  it("diz quanto mudou em relação ao mês anterior", () => {
    expect(flat(compare(20000, 8000, "2026-11"))).toBe("R$ 120,00 a mais que em novembro");
    expect(flat(compare(8000, 20000, "2026-11"))).toBe("R$ 120,00 a menos que em novembro");
    expect(flat(compare(8000, 0, "2026-03"))).toBe("R$ 80,00 a mais que em março");
    expect(compare(500, 500, "2026-11")).toEqual({ text: "Igual a novembro", suffix: "" });
  });
});
