"use client";

import { formatBrl, shiftMonth, type TransactionType } from "@cash/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoadError, RowsSkeleton } from "@/components/list-states";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { MonthStrip } from "@/features/period/MonthStrip";
import { navHref, periodName } from "@/features/period/period";
import { usePeriod } from "@/features/period/use-period";
import { useTransactionSheet } from "@/features/transactions/TransactionSheetProvider";
import { cn } from "@/lib/utils";
import { CategoryRibbon } from "./CategoryRibbon";
import { CategoryRows } from "./CategoryRows";
import { compare } from "./compare";
import { PeriodHeader } from "./PeriodHeader";
import { useByCategory, useMonthlyReport } from "./queries";

const COPY = {
  expense: { name: "Gastos", empty: "Nenhum gasto em" },
  income: { name: "Entradas", empty: "Nenhuma entrada em" },
} as const;

export function CategoryReportView({ type }: { type: TransactionType }) {
  const copy = COPY[type];
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const sheet = useTransactionSheet();
  const { period, current, window: strip, setPeriod } = usePeriod({ allowYear: true });
  const { month, year } = period;
  const periodText = periodName(period, current);

  const monthly = useMonthlyReport(strip.until, current);
  const q = useByCategory(type, year === undefined ? { month } : { year });
  const before = useByCategory(type, { month: shiftMonth(month, -1) }, { enabled: year === undefined });

  // só vale o que é do período escolhido: dado de transição (placeholder) nunca vira total nem comparação
  const report = q.isPlaceholderData ? undefined : q.data;
  const previous =
    year === undefined && report && before.data && !before.isPlaceholderData && before.data.totalCents > 0 ? before.data : undefined;

  function note() {
    if (!report) return null;
    if (year !== undefined) return year === Number(current.slice(0, 4)) ? "Soma do ano até agora." : "Soma de janeiro a dezembro.";
    if (!previous) return null;
    const { text, suffix } = compare(report.totalCents, previous.totalCents, shiftMonth(month, -1));
    return `${text}${suffix}.`;
  }

  // a categoria aberta pode sumir (último lançamento excluído, outro mês): aí nenhuma fica aberta
  const wanted = params.get("categoria");
  const openId = q.data?.items.find((i) => i.categoryId === wanted)?.categoryId;

  function toggle(categoryId: string) {
    const next = new URLSearchParams(params.toString());
    if (categoryId === openId) next.delete("categoria");
    else next.set("categoria", categoryId);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PeriodHeader
        title={`${copy.name} de ${periodText}`}
        amount={report ? formatBrl(report.totalCents) : "—"}
        note={note()}
        testId="total"
        aside={
          <div className="flex flex-wrap gap-2 lg:pb-2">
            <Segmented
              label="Relatório"
              value={type}
              options={[
                { value: "expense", label: "Gastos", href: navHref("/gastos", params) },
                { value: "income", label: "Entradas", href: navHref("/entradas", params) },
              ]}
            />
            <Button
              variant={year === undefined ? "ghost" : "inverse"}
              aria-pressed={year !== undefined}
              className="h-auto min-h-11 self-stretch"
              onClick={() => setPeriod(year === undefined ? { month, year: Number(month.slice(0, 4)) } : { month })}
            >
              Ano todo
            </Button>
          </div>
        }
      />
      <MonthStrip window={strip} period={period} items={monthly.data?.items} show={type} size="short" onSelect={setPeriod} />

      <section aria-busy={q.isPlaceholderData}>
        {q.isPending ? (
          <RowsSkeleton label="Carregando relatório" />
        ) : q.isError ? (
          <LoadError message="Não foi possível carregar o relatório." onRetry={() => void q.refetch()} />
        ) : q.data.items.length === 0 ? (
          <div className="flex flex-col items-start gap-4 py-6">
            <p className="text-text-secondary">
              {copy.empty} {periodText}.
            </p>
            <Button onClick={() => sheet.open()}>Registrar lançamento</Button>
          </div>
        ) : (
          <div
            className={cn(
              "flex animate-in flex-col gap-4 transition-opacity duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2",
              q.isPlaceholderData && "opacity-50",
            )}
          >
            <CategoryRibbon items={q.data.items} activeId={openId} tall />
            <CategoryRows
              label={`${copy.name} por categoria, ${periodText}`}
              items={q.data.items}
              period={period}
              previous={previous}
              openId={openId}
              onToggle={toggle}
            />
          </div>
        )}
      </section>
    </div>
  );
}
