import { describe, expect, it } from "vitest";
import { findPeriod, resolveDayMonth } from "./period.js";

describe("resolveDayMonth", () => {
  it("usa o ano do período", () => {
    expect(resolveDayMonth("03/11", "2026-11-01", "2026-11-30")).toBe("2026-11-03");
  });
  it("período que cruza o ano", () => {
    expect(resolveDayMonth("28/12", "2026-12-15", "2027-01-14")).toBe("2026-12-28");
    expect(resolveDayMonth("05/01", "2026-12-15", "2027-01-14")).toBe("2027-01-05");
  });
  it("fora do período → null", () => {
    expect(resolveDayMonth("05/02", "2026-11-01", "2026-11-30")).toBeNull();
    expect(resolveDayMonth("05/02/2026", "2026-11-01", "2026-11-30")).toBeNull();
  });
  it("data completa dentro do período", () => {
    expect(resolveDayMonth("15/11/2026", "2026-11-01", "2026-11-30")).toBe("2026-11-15");
  });
  it("data inexistente → null", () => {
    expect(resolveDayMonth("31/11", "2026-11-01", "2026-11-30")).toBeNull();
  });
});

describe("findPeriod", () => {
  it("texto com 'a'", () => {
    expect(findPeriod("Período do extrato: 01/11/2026 a 30/11/2026")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
  it("nomes de arquivo", () => {
    expect(findPeriod("extrato_02-12-2026_a_08-12-2026_ABC.pdf")).toEqual({ from: "2026-12-02", to: "2026-12-08" });
    expect(findPeriod("Extrato-26-10-2026-a-26-11-2026-OFX.ofx")).toEqual({ from: "2026-10-26", to: "2026-11-26" });
  });
  it("sem intervalo: mín/máx das datas completas", () => {
    expect(findPeriod("03/11/2026 x\n10/11/2026 y\n01/11/2026 z")).toEqual({ from: "2026-11-01", to: "2026-11-10" });
  });
  it("sem datas → null", () => {
    expect(findPeriod("nada aqui")).toBeNull();
  });
});
