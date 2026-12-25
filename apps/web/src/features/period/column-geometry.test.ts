import { describe, expect, it } from "vitest";
import { axisLabel, columnGeometry, linePath, niceTicks } from "./column-geometry";

const item = (income: number, expense: number) => ({ incomeCents: income * 100, expenseCents: expense * 100, balanceCents: (income - expense) * 100 });
const reais = (max: number, min = 0) => niceTicks(max * 100, min * 100).map((t) => t / 100);

describe("niceTicks", () => {
  it("escolhe valores redondos, como no gráfico anterior", () => {
    expect(reais(4450, -800)).toEqual([4500, 3000, 1500, 0, -1500]);
    expect(reais(4450)).toEqual([4500, 3000, 1500, 0]);
    expect(reais(100)).toEqual([100, 75, 50, 25, 0]);
  });
  it("cobre os extremos com no máximo 5 linhas, do centavo ao bilhão", () => {
    for (const [max, min] of [[0.01, 0], [0.07, -0.03], [9.99, 0], [1234.56, -98765.43], [999_999_999.99, -1_000_000_000]] as const) {
      const t = niceTicks(Math.round(max * 100), Math.round(min * 100));
      expect(t.length).toBeLessThanOrEqual(5);
      expect(t.length).toBeGreaterThanOrEqual(2);
      expect(t[0]).toBeGreaterThanOrEqual(max * 100);
      expect(t.at(-1)).toBeLessThanOrEqual(min * 100);
      expect(t).toContain(0);
      expect(t.every(Number.isInteger)).toBe(true);
    }
  });
  it("sem valores mostra só o zero", () => expect(niceTicks(0, 0)).toEqual([0]));
});

describe("columnGeometry", () => {
  it("barras acima do zero e linha no ponto de entradas − saídas", () => {
    const g = columnGeometry([item(400, 300), item(200, 100)], false);
    expect(g.baseline).toBe(100);
    expect(g.bars).toEqual([{ income: 100, expense: 75 }, { income: 50, expense: 25 }]);
    expect(g.line).toEqual([75, 75]); // 100 de 400: 25% acima do zero
  });
  it("com saldo negativo a linha passa abaixo do zero, na mesma escala das barras", () => {
    const g = columnGeometry([item(300, 400), item(0, 0)], false); // de 400 a −100
    expect(g.baseline).toBe(80);
    expect(g.bars[0]).toEqual({ income: 75, expense: 100 }); // % da parte acima do zero
    expect(g.line).toEqual([100, 80]);
  });
  it("com escala redonda, os extremos são os das linhas de grade", () => {
    const g = columnGeometry([item(4450, 2300), item(2300, 3100)], true);
    expect(g.ticks.map((t) => [t.cents / 100, Math.round(t.top)])).toEqual([[4500, 0], [3000, 25], [1500, 50], [0, 75], [-1500, 100]]);
    expect(g.baseline).toBe(75);
  });
  it("conta vazia: tudo no zero, sem NaN", () => {
    for (const nice of [true, false]) {
      const g = columnGeometry([item(0, 0), item(0, 0)], nice);
      expect(g).toMatchObject({ baseline: 100, bars: [{ income: 0, expense: 0 }, { income: 0, expense: 0 }], line: [100, 100] });
    }
  });
});

describe("linePath", () => {
  const pts: [number, number][] = [[0, 50], [10, 20], [20, 90], [30, 90], [40, 10]];
  it("reta liga os pontos", () => expect(linePath(pts.slice(0, 3), false)).toBe("M0,50L10,20L20,90"));
  it("curva passa em todos os pontos e nunca sai da faixa entre dois vizinhos", () => {
    const d = linePath(pts, true);
    const segments = [...d.matchAll(/C([-\d.]+),([-\d.]+) ([-\d.]+),([-\d.]+) ([-\d.]+),([-\d.]+)/g)].map((m) => m.slice(1).map(Number));
    expect(segments.map((s) => [s[4], s[5]])).toEqual(pts.slice(1));
    segments.forEach((s, i) => {
      const [lo, hi] = [Math.min(pts[i]![1], pts[i + 1]![1]), Math.max(pts[i]![1], pts[i + 1]![1])];
      for (const y of [s[1]!, s[3]!]) {
        expect(y).toBeGreaterThanOrEqual(lo);
        expect(y).toBeLessThanOrEqual(hi);
      }
    });
  });
  it("com menos de dois pontos não há linha", () => {
    expect(linePath([], true)).toBe("");
    expect(linePath([[1, 2]], true)).toBe("");
  });
});

describe("axisLabel", () => {
  it("valor inteiro em reais; a partir de 100 mil, abreviado para caber", () => {
    const flat = (c: number) => axisLabel(c).replace(/\s/g, " ");
    expect(flat(450000)).toBe("R$ 4.500,00");
    expect(flat(-150000)).toBe("-R$ 1.500,00");
    expect(flat(0)).toBe("R$ 0,00");
    expect(flat(75_000_000)).toBe("R$ 750 mil");
    expect(flat(-150_000_000)).toBe("-R$ 1,5 mi");
    expect(flat(100_000_000_000)).toBe("R$ 1 bi");
  });
});
