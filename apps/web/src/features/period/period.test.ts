import { describe, expect, it } from "vitest";
import { isInPeriod, monthName, navHref, parsePeriod, periodName, periodParams, shortMonth, stripWindow } from "./period";

const cur = "2027-01";
const qs = (s: string) => new URLSearchParams(s);
const year = (y: number) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`);

describe("parsePeriod", () => {
  it.each(["", "mes=2027-13", "mes=2099-01", "mes=1999-12", "mes=0000-01", "ano=1999", "ano=2099", "ano=abc", "ano="])(
    "período ausente, inválido ou futuro (%s) cai no mês atual",
    (s) => expect(parsePeriod(qs(s), cur)).toEqual({ month: cur }),
  );
  it("lê mês e ano válidos", () => {
    expect(parsePeriod(qs("mes=2026-07"), cur)).toEqual({ month: "2026-07" });
    expect(parsePeriod(qs("mes=2026-07&ano=2026"), cur)).toEqual({ month: "2026-07", year: 2026 });
  });
  it("ano sem mês, ou com mês de outro ano, usa dezembro; no ano corrente, o mês atual", () => {
    expect(parsePeriod(qs("ano=2026"), cur)).toEqual({ month: "2026-12", year: 2026 });
    expect(parsePeriod(qs("mes=2025-03&ano=2026"), cur)).toEqual({ month: "2026-12", year: 2026 });
    expect(parsePeriod(qs("ano=2027"), cur)).toEqual({ month: "2027-01", year: 2027 });
  });
});

describe("periodParams", () => {
  it("escreve mes e ano", () => {
    expect(periodParams({ month: "2026-07" })).toEqual({ mes: "2026-07", ano: undefined });
    expect(periodParams({ month: "2026-07", year: 2026 })).toEqual({ mes: "2026-07", ano: "2026" });
  });
});

describe("stripWindow", () => {
  it("por padrão são os 12 meses que terminam no mês atual", () => {
    const w = stripWindow({ month: cur }, cur);
    expect(w).toMatchObject({ until: "2027-01", next: null, prev: { month: "2026-01" } });
    expect(w.months).toHaveLength(12);
    expect([w.months[0], w.months[11]]).toEqual(["2026-02", "2027-01"]);
  });
  it("anda em blocos de 12, e um mês antigo abre o bloco dele", () => {
    expect(stripWindow({ month: "2026-02" }, cur).until).toBe("2027-01");
    expect(stripWindow({ month: "2026-01" }, cur)).toMatchObject({ until: "2026-01", prev: { month: "2025-01" }, next: { month: "2027-01" } });
    expect(stripWindow({ month: "2024-06" }, cur).until).toBe("2025-01");
  });
  it("ano encerrado mostra janeiro a dezembro e as setas trocam o ano", () => {
    const w = stripWindow({ month: "2026-07", year: 2026 }, cur);
    expect(w.months).toEqual(year(2026));
    expect(w.prev).toEqual({ month: "2025-12", year: 2025 });
    expect(w.next).toEqual({ month: "2027-01", year: 2027 });
    expect(stripWindow({ month: "2025-12", year: 2025 }, cur).next).toEqual({ month: "2026-12", year: 2026 });
  });
  it("ano atual mantém a fita do mês atual", () => {
    expect(stripWindow({ month: cur, year: 2027 }, cur)).toMatchObject({ until: cur, next: null, prev: { month: "2026-12", year: 2026 } });
  });
  it("não volta para antes de 2000", () => {
    expect(stripWindow({ month: "2000-06" }, "2027-01").prev).toBeNull();
    expect(stripWindow({ month: "2000-12", year: 2000 }, cur).prev).toBeNull();
    // bloco 2001-02…2002-01: o anterior (2000-02…2001-01) existe; o de antes começaria em 1999-02
    expect(stripWindow({ month: "2001-06" }, cur).prev).toEqual({ month: "2001-01" });
    expect(stripWindow({ month: "2001-01" }, cur).prev).toBeNull();
  });
});

describe("isInPeriod", () => {
  it("compara por mês ou por ano", () => {
    expect(isInPeriod("2026-07", { month: "2026-07" })).toBe(true);
    expect(isInPeriod("2026-08", { month: "2026-07" })).toBe(false);
    expect(isInPeriod("2026-08", { month: "2026-07", year: 2026 })).toBe(true);
    expect(isInPeriod("2027-01", { month: "2026-07", year: 2026 })).toBe(false);
  });
});

describe("nomes", () => {
  it("monthName e shortMonth", () => {
    expect(monthName("2026-12")).toBe("dezembro");
    expect(monthName("2026-03")).toBe("março");
    expect(shortMonth("2026-09")).toBe("set"); // o Intl pode devolver "set."
    expect(shortMonth("2026-05")).toBe("mai");
  });
  it("periodName só mostra o ano quando não é o corrente", () => {
    expect(periodName({ month: "2027-01" }, cur)).toBe("janeiro");
    expect(periodName({ month: "2026-12" }, cur)).toBe("dezembro de 2026");
    expect(periodName({ month: "2026-12", year: 2026 }, cur)).toBe("2026");
  });
});

describe("navHref", () => {
  it("leva o mês entre as telas e deixa os filtros para trás", () => {
    expect(navHref("/gastos", qs(""))).toBe("/gastos");
    expect(navHref("/gastos", qs("mes=2026-08&tipo=saida&categoria=x"))).toBe("/gastos?mes=2026-08");
    expect(navHref("/gastos", qs("mes=lixo"))).toBe("/gastos");
  });
  it("só Gastos e Entradas levam o ano", () => {
    expect(navHref("/visao-geral", qs("mes=2026-08&ano=2026"))).toBe("/visao-geral?mes=2026-08");
    expect(navHref("/lancamentos", qs("mes=2026-08&ano=2026"))).toBe("/lancamentos?mes=2026-08");
    expect(navHref("/entradas", qs("mes=2026-08&ano=2026"))).toBe("/entradas?mes=2026-08&ano=2026");
  });
});
