"use client";

import { formatBrl, monthLabel } from "@cash/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import type { MonthlyItem } from "@/features/reports/monthly-data";
import { cn } from "@/lib/utils";
import { useChartStyle, type ChartStyle } from "./chart-style";
import { ChartAxis, ChartGrid, ChartLegend, ChartTooltip, ColumnBars, DifferenceLine } from "./ColumnChart";
import { columnGeometry } from "./column-geometry";
import { isInPeriod, shortMonth, type Period, type StripWindow } from "./period";
import { stripGeometry, type StripShow } from "./strip-geometry";

export interface MonthStripProps {
  window: StripWindow;
  period: Period;
  /** `undefined` enquanto carrega. Meses sem dado aparecem sem valores. */
  items: MonthlyItem[] | undefined;
  show: StripShow;
  size: "tall" | "short";
  onSelect: (p: Period) => void;
}

const EMPTY = { incomeCents: 0, expenseCents: 0, balanceCents: 0 };

const HEIGHT: Record<MonthStripProps["size"], Record<ChartStyle, string>> = {
  tall: { fita: "h-28 lg:h-37", linha: "h-32 lg:h-44", classico: "h-40 lg:h-50" },
  short: { fita: "h-15 lg:h-18", linha: "h-18 lg:h-22", classico: "h-18 lg:h-22" },
};

function monthDescription(month: string, item: MonthlyItem | undefined, show: StripShow, withDifference: boolean): string {
  if (!item) return monthLabel(month);
  const parts = [
    show !== "expense" && `entrou ${formatBrl(item.incomeCents)}`,
    show !== "income" && `saiu ${formatBrl(item.expenseCents)}`,
    withDifference && `diferença ${formatBrl(item.balanceCents)}`,
  ].filter(Boolean);
  return `${monthLabel(month)}: ${parts.join(", ")}`;
}

/** Fita de 12 meses: gráfico e seletor de período ao mesmo tempo. */
export function MonthStrip({ window: strip, period, items, show, size, onSelect }: MonthStripProps) {
  const { months, prev, next } = strip;
  const data = months.map((m) => items?.find((i) => i.month === m));
  const totals = data.map((d) => d ?? EMPTY);

  // Gastos e Entradas mostram um valor só, sem diferença para a linha: ficam sempre com a fita
  const chosen = useChartStyle();
  const chartStyle = show === "both" ? chosen : "fita";
  const height = HEIGHT[size][chartStyle];
  const { upGrow, downGrow, bars } = stripGeometry(totals, show);
  const columns = chartStyle === "fita" ? null : columnGeometry(totals, chartStyle === "classico");
  const loaded = data.every((d) => d !== undefined);
  const detailed = chartStyle === "classico" && size === "tall"; // valores na lateral e caixa com os números

  const selected = months.filter((m) => isInPeriod(m, period)).length;
  const first = months.findIndex((m) => isInPeriod(m, period));
  // o ano só é óbvio quando a fita é janeiro a dezembro do ano corrente
  const showYear = next !== null || months[0]!.slice(0, 4) !== months[11]!.slice(0, 4);

  // no celular a fita rola: ao abrir e ao trocar de bloco, o mês escolhido fica à vista
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    const target = el?.querySelector<HTMLElement>("[data-current]");
    if (!el || !target) return;
    const box = el.getBoundingClientRect();
    const at = target.getBoundingClientRect();
    el.scrollLeft += at.left + at.width / 2 - (box.left + box.width / 2);
  }, [strip.until]);

  const arrowLabel = (p: Period | null, fallback: string) => (p?.year === undefined ? fallback : `Ano de ${p.year}`);
  const arrow =
    "inline-flex size-11 shrink-0 items-center justify-center self-center rounded-full text-text-secondary outline-none transition-colors hover:bg-surface-elevated hover:text-text-primary focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-30 lg:absolute lg:top-1/2 lg:-translate-y-1/2";

  const chart = (
    // as setas ficam nas pontas da área rolável no celular e na margem da página no computador
    <div
      ref={scroller}
      className="relative -mx-(--page-gutter) flex overflow-x-auto px-(--page-gutter) py-1 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0"
    >
      <button
        type="button"
        aria-label={arrowLabel(prev, "12 meses anteriores")}
        disabled={!prev}
        onClick={() => prev && onSelect(prev)}
        className={cn(arrow, "lg:-left-12")}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>

      {columns && detailed ? <ChartAxis geometry={columns} className={height} /> : null}

      <div role="group" aria-label="Escolher mês" className="relative grid min-w-[720px] flex-1 grid-cols-12 lg:min-w-0">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 rounded-lg bg-surface-elevated transition-[transform,width] duration-(--motion-slow) ease-(--ease-editorial)"
          style={{ width: `${(selected / 12) * 100}%`, transform: `translateX(${(first / Math.max(1, selected)) * 100}%)` }}
        />
        {columns && chartStyle !== "fita" ? <ChartGrid geometry={columns} chartStyle={chartStyle} className={height} /> : null}
        {months.map((month, i) => {
          const on = isInPeriod(month, period);
          const label = shortMonth(month);
          return (
            <button
              key={i}
              type="button"
              aria-pressed={on}
              aria-label={monthDescription(month, data[i], show, columns !== null)}
              data-current={month === period.month ? "" : undefined}
              onClick={() => onSelect({ month })}
              className="group relative flex flex-col items-center gap-2.5 rounded-lg pt-3.5 pb-2.5 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
            >
              {columns && chartStyle !== "fita" ? (
                <span aria-hidden="true" className={cn("relative w-full", height)}>
                  <ColumnBars geometry={columns} index={i} chartStyle={chartStyle} dimmed={chartStyle === "linha" && !on} />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex w-[34%] flex-col transition-opacity duration-(--motion-normal)",
                    height,
                    on ? "opacity-100" : "opacity-40 group-hover:opacity-75",
                  )}
                >
                  <Bar side="up" grow={upGrow} height={bars[i]!.up} />
                  <span className="h-[3px] shrink-0" />
                  <Bar side="down" grow={downGrow} height={bars[i]!.down} />
                </span>
              )}
              <span
                className={cn(
                  "text-[13px] leading-tight transition-colors duration-(--motion-normal)",
                  on ? "font-semibold text-text-primary" : "text-text-secondary",
                )}
              >
                {showYear && month.endsWith("-01") ? `${label} ${month.slice(2, 4)}` : label}
              </span>
              {detailed && data[i] ? <ChartTooltip item={data[i]} side={i < 7 ? "right" : "left"} /> : null}
            </button>
          );
        })}
        {columns && chartStyle !== "fita" && loaded ? (
          <DifferenceLine geometry={columns} selected={months.indexOf(period.month)} chartStyle={chartStyle} className={height} />
        ) : null}
      </div>

      <button
        type="button"
        aria-label={arrowLabel(next, "12 meses seguintes")}
        disabled={!next}
        onClick={() => next && onSelect(next)}
        className={cn(arrow, "max-lg:disabled:hidden lg:-right-12")}
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
    </div>
  );

  return columns ? (
    <div className="flex flex-col gap-2">
      {chart}
      <ChartLegend />
    </div>
  ) : (
    chart
  );
}

function Bar({ side, grow, height }: { side: "up" | "down"; grow: number; height: number }) {
  return (
    <span
      className={cn(
        "flex min-h-0 w-full basis-0 transition-[flex-grow] duration-(--motion-slow) ease-(--ease-editorial)",
        side === "up" ? "items-end" : "items-start",
      )}
      style={{ flexGrow: grow }}
    >
      <span
        className={cn(
          "block w-full transition-[height] duration-(--motion-slow) ease-(--ease-editorial)",
          side === "up" ? "rounded-t bg-success" : "rounded-b bg-danger",
        )}
        style={{ height: `${height}%` }}
      />
    </span>
  );
}
