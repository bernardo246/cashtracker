"use client";

import { CHART_STYLES, setChartStyle, useChartStyle, type ChartStyle } from "@/features/period/chart-style";
import { columnGeometry, linePath } from "@/features/period/column-geometry";
import { cn } from "@/lib/utils";

// [entradas, saídas] de exemplo, só para a miniatura
const SAMPLE = ([[33, 24], [45, 23], [23, 31], [38, 24], [41, 24]] as const).map(([i, e]) => ({
  incomeCents: i * 100, expenseCents: e * 100, balanceCents: (i - e) * 100,
}));
const W = 150;
const H = 64;
const STEP = W / SAMPLE.length;

/** Miniatura do estilo, com o mesmo cálculo do gráfico de verdade. */
function StylePreview({ chartStyle }: { chartStyle: ChartStyle }) {
  const center = (i: number) => STEP * (i + 0.5);
  const svg = "h-auto w-full overflow-visible";

  if (chartStyle === "fita") {
    const zero = 36;
    const k = 34 / 4500;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className={svg}>
        {SAMPLE.map((s, i) => (
          <g key={i} opacity={i === SAMPLE.length - 1 ? 1 : 0.42}>
            <rect className="fill-success" x={center(i) - 5} y={zero - s.incomeCents * k} width={10} height={s.incomeCents * k} rx={2} />
            <rect className="fill-danger" x={center(i) - 5} y={zero + 2} width={10} height={s.expenseCents * k} rx={2} />
          </g>
        ))}
      </svg>
    );
  }

  const classic = chartStyle === "classico";
  const g = columnGeometry(SAMPLE, classic);
  const y = (percent: number) => 3 + (percent / 100) * (H - 6);
  const zero = y(g.baseline);
  const width = classic ? 10 : 8;
  const points = g.line.map((p, i) => [center(i), y(p)] as const);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className={svg}>
      {(classic ? g.ticks.map((t) => t.top) : [g.baseline]).map((t) => (
        <line key={t} x1={0} x2={W} y1={y(t)} y2={y(t)} className="stroke-border" />
      ))}
      {g.bars.map((b, i) => (
        <g key={i} opacity={classic || i === SAMPLE.length - 1 ? 1 : 0.42}>
          <rect className="fill-success" x={center(i) - width - 0.5} y={zero - (b.income / 100) * (zero - 3)} width={width} height={(b.income / 100) * (zero - 3)} rx={1.5} />
          <rect className="fill-danger" x={center(i) + 0.5} y={zero - (b.expense / 100) * (zero - 3)} width={width} height={(b.expense / 100) * (zero - 3)} rx={1.5} />
        </g>
      ))}
      <path d={linePath(points, classic)} fill="none" strokeWidth={1.5} className="stroke-info" />
      {points.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={2.2} className="fill-info" />
      ))}
    </svg>
  );
}

/** Escolha do estilo do gráfico dos meses. Vale na hora, só neste aparelho. */
export function ChartStylePicker() {
  const current = useChartStyle();
  return (
    <section aria-labelledby="chart-style-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="chart-style-title" className="text-lg font-semibold tracking-[-0.01em]">
          Estilo dos gráficos
        </h2>
        <p className="text-sm text-text-secondary">Muda a Visão geral e os Lançamentos, só neste aparelho.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {CHART_STYLES.map((s) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={current === s.value}
            onClick={() => setChartStyle(s.value)}
            className={cn(
              "flex min-w-0 flex-col gap-3 rounded-lg border p-3 text-left text-sm font-medium outline-none transition-colors duration-(--motion-normal) focus-visible:ring-2 focus-visible:ring-primary",
              current === s.value ? "border-primary bg-surface-elevated" : "border-transparent bg-surface hover:bg-surface-elevated",
            )}
          >
            <StylePreview chartStyle={s.value} />
            {s.label}
          </button>
        ))}
      </div>
    </section>
  );
}
