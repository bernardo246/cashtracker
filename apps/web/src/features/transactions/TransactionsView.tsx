"use client";

import type { TransactionType } from "@cash/shared";
import { Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoadError } from "@/components/list-states";
import { Button } from "@/components/ui/button";
import { MonthStrip } from "@/features/period/MonthStrip";
import { periodName } from "@/features/period/period";
import { usePeriod } from "@/features/period/use-period";
import { FlowTotals } from "@/features/reports/PeriodHeader";
import { useByCategory, useMonthlyReport } from "@/features/reports/queries";
import { useAllCategories } from "./queries";
import { TransactionFilters, type FilterCategory } from "./TransactionFilters";
import { TransactionList } from "./TransactionList";

const TIPO: Record<string, TransactionType> = { entrada: "income", saida: "expense" };
const TIPO_PARAM: Record<TransactionType, string> = { income: "entrada", expense: "saida" };

/** Categorias que têm lançamento no mês. A filtrada aparece mesmo sem nenhum, para dar para tirá-la. */
function useMonthCategories(month: string, type?: TransactionType, categoryId?: string): FilterCategory[] {
  const expense = useByCategory("expense", { month }, { enabled: type !== "income" });
  const income = useByCategory("income", { month }, { enabled: type !== "expense" });
  const present = [...(type === "income" ? [] : (expense.data?.items ?? [])), ...(type === "expense" ? [] : (income.data?.items ?? []))].map(
    (c) => ({ id: c.categoryId, name: c.name, icon: c.icon }),
  );
  const missing = categoryId !== undefined && !present.some((c) => c.id === categoryId);
  const all = useAllCategories({ enabled: missing });
  const extra = missing ? all.data?.find((c) => c.id === categoryId) : undefined;
  return extra ? [...present, extra] : present;
}

export function TransactionsView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { period, current, window: strip, setPeriod } = usePeriod();
  const type = TIPO[params.get("tipo") ?? ""];
  const categoryId = params.get("categoria") ?? undefined;

  const monthly = useMonthlyReport(strip.until, current);
  const totals = monthly.data?.items.find((i) => i.month === period.month);
  const categories = useMonthCategories(period.month, type, categoryId);
  const periodText = periodName(period, current);

  function setFilters(changes: { tipo?: string; categoria?: string }) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h1 className="grow text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] lg:text-4xl">Lançamentos de {periodText}</h1>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <FlowTotals incomeCents={totals?.incomeCents} expenseCents={totals?.expenseCents} />
          <Button asChild variant="secondary" className="lg:mb-2.5">
            <Link href="/lancamentos/importar">
              <Upload aria-hidden="true" />
              Importar extrato
            </Link>
          </Button>
        </div>
      </header>
      <MonthStrip window={strip} period={period} items={monthly.data?.items} show="both" size="short" onSelect={setPeriod} />
      {monthly.isError ? <LoadError message="Não foi possível carregar os totais." onRetry={() => void monthly.refetch()} /> : null}
      <div className="flex animate-in flex-col gap-6 duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2">
        <TransactionFilters
          type={type}
          categoryId={categoryId}
          categories={categories}
          // trocar o tipo limpa a categoria, que pode não pertencer ao novo tipo
          onTypeChange={(t) => setFilters({ tipo: t && TIPO_PARAM[t], categoria: undefined })}
          onCategoryChange={(c) => setFilters({ categoria: c })}
        />
        <TransactionList
          month={period.month}
          periodText={periodText}
          type={type}
          categoryId={categoryId}
          onClearFilters={() => setFilters({ tipo: undefined, categoria: undefined })}
        />
      </div>
    </div>
  );
}
