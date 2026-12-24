"use client";

import { useSearchParams } from "next/navigation";
import { LoadError, RowsSkeleton } from "@/components/list-states";
import { Button } from "@/components/ui/button";
import { MonthStrip } from "@/features/period/MonthStrip";
import { navHref, periodName, type Period } from "@/features/period/period";
import { usePeriod } from "@/features/period/use-period";
import { useRecentTransactions } from "@/features/transactions/queries";
import { signed, TransactionRow } from "@/features/transactions/TransactionRow";
import { useTransactionSheet } from "@/features/transactions/TransactionSheetProvider";
import { cn } from "@/lib/utils";
import type { MonthlyItem } from "./monthly-data";
import { FlowTotals, PeriodHeader } from "./PeriodHeader";
import { useMonthlyReport } from "./queries";
import { SectionHeader } from "./SectionHeader";
import { TopCategories } from "./TopCategories";

const RECENT = "Últimos lançamentos";

function flowNote(m: MonthlyItem): string {
  if (m.incomeCents === 0) return "Nada entrou neste mês.";
  const per100 = Math.round((m.expenseCents / m.incomeCents) * 100);
  return `De cada R$ 100 que entraram, R$ ${per100.toLocaleString("pt-BR")} saíram.`;
}

function RecentTransactions({ period, periodText, href }: { period: Period; periodText: string; href: string }) {
  const sheet = useTransactionSheet();
  const q = useRecentTransactions(period.month, 6);
  return (
    <section aria-busy={q.isPlaceholderData} className="flex min-w-0 flex-col gap-4">
      <SectionHeader title={RECENT} href={href} link="Ver todos" />
      {q.isPending ? (
        <RowsSkeleton label="Carregando lançamentos" />
      ) : q.isError ? (
        <LoadError message="Não foi possível carregar os lançamentos." onRetry={() => void q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <div className="flex flex-col items-start gap-4 py-4">
          <p className="text-text-secondary">Nenhum lançamento em {periodText}.</p>
          <Button onClick={() => sheet.open()}>Registrar lançamento</Button>
        </div>
      ) : (
        <ul aria-label={RECENT} className={cn("flex flex-col transition-opacity duration-(--motion-normal)", q.isPlaceholderData && "opacity-50")}>
          {q.data.items.map((t) => (
            <TransactionRow key={t.id} transaction={t} onSelect={sheet.open} detail="date" />
          ))}
        </ul>
      )}
    </section>
  );
}

export function OverviewView() {
  const params = useSearchParams();
  const { period, current, window: strip, setPeriod } = usePeriod();
  const q = useMonthlyReport(strip.until, current);
  const month = q.data?.items.find((i) => i.month === period.month);
  const periodText = periodName(period, current);
  const balance = month?.balanceCents ?? 0;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PeriodHeader
        title={`Saldo de ${periodText}`}
        amount={month ? signed(balance) : "—"}
        tone={balance > 0 ? "income" : balance < 0 ? "expense" : "neutral"}
        note={month && flowNote(month)}
        aside={<FlowTotals incomeCents={month?.incomeCents} expenseCents={month?.expenseCents} />}
        testId="balance"
      />
      <MonthStrip window={strip} period={period} items={q.data?.items} show="both" size="tall" onSelect={setPeriod} />
      {q.isError ? <LoadError message="Não foi possível carregar os totais." onRetry={() => void q.refetch()} /> : null}
      <div className="grid animate-in gap-8 duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2 lg:grid-cols-2 lg:gap-16">
        <TopCategories period={period} periodText={periodText} href={navHref("/gastos", params)} />
        <RecentTransactions period={period} periodText={periodText} href={navHref("/lancamentos", params)} />
      </div>
    </div>
  );
}
