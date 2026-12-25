import { formatBrl } from "@cash/shared";

interface Totals {
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
}

export interface ColumnGeometry {
  /** Posição do zero, em % a partir do topo. */
  baseline: number;
  /** Altura das barras, em % da parte acima do zero. */
  bars: { income: number; expense: number }[];
  /** Posição da diferença (entradas − saídas) de cada mês, em % a partir do topo. */
  line: number[];
  /** Linhas de grade, de cima para baixo (só na escala redonda). */
  ticks: { cents: number; top: number }[];
}

const NICE = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
const MAX_INTERVALS = 4;

/** Valores redondos que cobrem de `min` a `max` (em centavos), do maior ao menor, sempre passando pelo zero. */
export function niceTicks(max: number, min: number): number[] {
  if (max <= 0 && min >= 0) return [0];
  const magnitude = 10 ** Math.floor(Math.log10((max - min) / MAX_INTERVALS));
  for (const scale of [magnitude, magnitude * 10]) {
    for (const n of NICE) {
      const step = Math.max(1, Math.round(n * scale));
      const top = Math.ceil(max / step);
      const bottom = Math.floor(min / step);
      if (top - bottom <= MAX_INTERVALS) return Array.from({ length: top - bottom + 1 }, (_, i) => (top - i) * step || 0);
    }
  }
  return [max, 0, min]; // não acontece: o maior passo é 100 × a ordem de grandeza
}

export function columnGeometry(items: Totals[], nice: boolean): ColumnGeometry {
  const max = Math.max(0, ...items.map((i) => Math.max(i.incomeCents, i.expenseCents)));
  const min = Math.min(0, ...items.map((i) => i.balanceCents));
  const ticks = nice ? niceTicks(max, min) : [];
  const high = nice ? ticks[0]! : max;
  const low = nice ? ticks.at(-1)! : min;
  const range = high - low || 1;
  const top = (cents: number) => (high === low ? 100 : ((high - cents) / range) * 100);
  const height = (cents: number) => (high > 0 ? (cents / high) * 100 : 0);
  return {
    baseline: top(0),
    bars: items.map((i) => ({ income: height(i.incomeCents), expense: height(i.expenseCents) })),
    line: items.map((i) => top(i.balanceCents)),
    ticks: ticks.map((cents) => ({ cents, top: top(cents) })),
  };
}

type Point = readonly [x: number, y: number];
const round = (n: number) => Number(n.toFixed(3));

/** Inclinação em cada ponto para uma curva monótona (Fritsch–Carlson, a mesma do gráfico anterior): não passa do valor real. */
function slopes(p: readonly Point[]): number[] {
  const d = p.slice(1).map((b, i) => (b[1] - p[i]![1]) / (b[0] - p[i]![0]));
  if (d.length === 1) return [d[0]!, d[0]!];
  const inner = d.slice(1).map((next, i) => {
    const prev = d[i]!;
    const [h0, h1] = [p[i + 1]![0] - p[i]![0], p[i + 2]![0] - p[i + 1]![0]];
    const mean = (prev * h1 + next * h0) / (h0 + h1);
    return (Math.sign(prev) + Math.sign(next)) * Math.min(Math.abs(prev), Math.abs(next), 0.5 * Math.abs(mean));
  });
  return [(3 * d[0]! - inner[0]!) / 2, ...inner, (3 * d.at(-1)! - inner.at(-1)!) / 2];
}

/** Caminho SVG pelos pontos: reto ou em curva suave. */
export function linePath(points: readonly Point[], curved: boolean): string {
  if (points.length < 2) return "";
  const start = `M${round(points[0]![0])},${round(points[0]![1])}`;
  if (!curved) return start + points.slice(1).map(([x, y]) => `L${round(x)},${round(y)}`).join("");
  const m = slopes(points);
  return (
    start +
    points
      .slice(1)
      .map(([x1, y1], i) => {
        const [x0, y0] = points[i]!;
        const third = (x1 - x0) / 3;
        return `C${round(x0 + third)},${round(y0 + m[i]! * third)} ${round(x1 - third)},${round(y1 - m[i + 1]! * third)} ${round(x1)},${round(y1)}`;
      })
      .join("")
  );
}

const compact = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });

/** Rótulo da lateral: "R$ 4.500,00"; a partir de 100 mil, "R$ 750 mil", para caber. */
export function axisLabel(cents: number): string {
  return Math.abs(cents) >= 10_000_000 ? compact.format(cents / 100) : formatBrl(cents);
}
