import { describe, expect, it } from "vitest";
import { stripGeometry } from "./strip-geometry";

const item = (incomeCents: number, expenseCents: number) => ({ incomeCents, expenseCents });

describe("stripGeometry", () => {
  it("altura é proporcional ao maior valor de cada lado, e os lados dividem o espaço na mesma escala", () => {
    expect(stripGeometry([item(200, 100), item(100, 50)], "both")).toEqual({
      upGrow: 2, downGrow: 1, bars: [{ up: 100, down: 100 }, { up: 50, down: 50 }],
    });
  });
  it("conta vazia: só os traços mínimos, sem NaN", () => {
    expect(stripGeometry(Array.from({ length: 12 }, () => item(0, 0)), "both")).toEqual({
      upGrow: 1, downGrow: 1, bars: Array.from({ length: 12 }, () => ({ up: 2, down: 2 })),
    });
  });
  it("um lado zerado não esmaga o outro nem some com o eixo", () => {
    expect(stripGeometry([item(0, 500000)], "both").upGrow).toBe(0.05);
    expect(stripGeometry([item(500000, 0)], "both").upGrow).toBe(20);
  });
  it("em Gastos só o lado de baixo ocupa espaço; em Entradas, só o de cima", () => {
    expect(stripGeometry([item(200, 100)], "expense")).toMatchObject({ upGrow: 0.0001, downGrow: 1 });
    expect(stripGeometry([item(200, 100)], "income")).toMatchObject({ upGrow: 1, downGrow: 0.0001 });
  });
});
