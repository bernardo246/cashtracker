import { formatBrl, monthLabel } from "@cash/shared";
import type { MonthlyItem } from "@/features/reports/monthly-data";
import { cn } from "@/lib/utils";
import type { ChartStyle } from "./chart-style";
import { axisLabel, linePath, type ColumnGeometry } from "./column-geometry";

export type ColumnStyle = Exclude<ChartStyle, "fita">;

const MOVE = "duration-(--motion-slow) ease-(--ease-editorial)";
const column = (i: number, count: number) => ((i + 0.5) / count) * 100;

/** Valores na lateral, alinhados às linhas de grade. Só no computador: abaixo disso o gráfico rola e eles ficariam fora da tela. */
export function ChartAxis({ geometry, className }: { geometry: ColumnGeometry; className: string }) {
  return (
    <div aria-hidden="true" data-testid="chart-axis" className="w-24 shrink-0 pt-3.5 max-lg:hidden">
      <div className={cn("relative", className)}>
        {geometry.ticks.map((t) => (
          <span key={t.cents} className="absolute right-2 -translate-y-1/2 text-xs whitespace-nowrap text-text-secondary" style={{ top: `${t.top}%` }}>
            {axisLabel(t.cents)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** O que fica atrás das barras: linhas de grade no Clássico; só a linha do zero em "Barras e linha". */
export function ChartGrid({ geometry, chartStyle, className }: { geometry: ColumnGeometry; chartStyle: ColumnStyle; className: string }) {
  const lines = chartStyle === "classico" ? geometry.ticks.map((t) => t.top) : [geometry.baseline];
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 top-3.5", className)}>
      {lines.map((top, i) => (
        <span key={i} className={cn("absolute inset-x-0 h-px bg-border transition-[top]", MOVE)} style={{ top: `${top}%` }} />
      ))}
    </div>
  );
}

/** As duas barras de um mês, apoiadas no zero. */
export function ColumnBars({ geometry, index, chartStyle, dimmed }: { geometry: ColumnGeometry; index: number; chartStyle: ColumnStyle; dimmed: boolean }) {
  const { income, expense } = geometry.bars[index]!;
  const bar = cn("rounded-t-[3px] transition-[height]", MOVE, chartStyle === "classico" ? "w-[37%]" : "w-[27%]");
  return (
    <span
      className={cn(
        "absolute inset-x-0 top-0 flex items-end justify-center transition-[height,opacity]",
        MOVE,
        chartStyle === "classico" ? "gap-1" : "gap-0.5",
        dimmed && "opacity-40 group-hover:opacity-75",
      )}
      style={{ height: `${geometry.baseline}%` }}
    >
      <span className={cn(bar, "bg-success")} style={{ height: `${income}%` }} />
      <span className={cn(bar, "bg-danger")} style={{ height: `${expense}%` }} />
    </span>
  );
}

/** A linha da diferença, por cima das barras. Os pontos são HTML para não deformarem com a largura. */
export function DifferenceLine({ geometry, selected, chartStyle, className }: { geometry: ColumnGeometry; selected: number; chartStyle: ColumnStyle; className: string }) {
  const count = geometry.line.length;
  const points = geometry.line.map((y, i) => [column(i, count), y] as const);
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 top-3.5", className)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <path
          data-chart-line
          d={linePath(points, chartStyle === "classico")}
          fill="none"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          className="stroke-info"
        />
      </svg>
      {points.map(([x, y], i) => (
        <span
          key={i}
          data-chart-dot
          className={cn("absolute -translate-1/2 rounded-full bg-info", i === selected ? "size-2.5" : "size-[7px]")}
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      ))}
    </div>
  );
}

/** Caixa com os números ao passar o mouse (Clássico). O nome do botão já diz tudo a leitores de tela. */
export function ChartTooltip({ item, side }: { item: MonthlyItem; side: "left" | "right" }) {
  const rows = [
    ["Diferença", item.balanceCents],
    ["Entrou", item.incomeCents],
    ["Saiu", item.expenseCents],
  ] as const;
  return (
    <span
      aria-hidden="true"
      data-chart-tooltip
      className={cn(
        "pointer-events-none absolute top-3.5 z-20 hidden flex-col gap-1.5 rounded-md border border-border bg-surface-elevated/80 px-3 py-2.5 text-left text-sm whitespace-nowrap text-text-primary backdrop-blur-sm group-hover:flex group-focus-visible:flex",
        side === "right" ? "left-full ml-1" : "right-full mr-1",
      )}
    >
      <span className="font-medium">{monthLabel(item.month)}</span>
      {rows.map(([name, cents]) => (
        <span key={name}>
          {name}: {formatBrl(cents)}
        </span>
      ))}
    </span>
  );
}

const LEGEND = [
  ["Entrou", "rounded-[3px] bg-success"],
  ["Saiu", "rounded-[3px] bg-danger"],
  ["Diferença", "rounded-full bg-info"],
] as const;

export function ChartLegend() {
  return (
    <ul aria-hidden="true" data-testid="chart-legend" className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-text-secondary">
      {LEGEND.map(([name, mark]) => (
        <li key={name} className="flex items-center gap-1.5">
          <span className={cn("size-2.5", mark)} />
          {name}
        </li>
      ))}
    </ul>
  );
}
