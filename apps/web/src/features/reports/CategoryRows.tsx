"use client";

import { formatBrl, shiftMonth, type ByCategoryReport } from "@cash/shared";
import { ChevronDown } from "lucide-react";
import { useId } from "react";
import { LoadError } from "@/components/list-states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { shortMonth, type Period } from "@/features/period/period";
import { CategoryBadge } from "@/features/transactions/CategoryBadge";
import { useTransactions } from "@/features/transactions/queries";
import { useTransactionSheet } from "@/features/transactions/TransactionSheetProvider";
import { cn } from "@/lib/utils";
import { compare } from "./compare";
import { categoryLabel, formatPct } from "./format";

type Item = ByCategoryReport["items"][number];

interface CategoryRowsProps {
  label: string;
  items: Item[];
  period: Period;
  /** Relatório do mês anterior, quando há com o que comparar. */
  previous?: ByCategoryReport;
  openId?: string;
  onToggle: (categoryId: string) => void;
}

/** Categorias do período; tocar em uma abre os lançamentos dela ali mesmo. */
export function CategoryRows({ label, items, period, previous, openId, onToggle }: CategoryRowsProps) {
  const id = useId();

  function detail(c: Item) {
    if (period.year !== undefined) return c.count === undefined ? null : `${c.count} ${c.count === 1 ? "lançamento" : "lançamentos"}`;
    if (!previous) return null;
    const before = previous.items.find((p) => p.categoryId === c.categoryId)?.totalCents ?? 0;
    const { text, suffix } = compare(c.totalCents, before, shiftMonth(period.month, -1));
    return (
      <>
        {text}
        <span className="max-md:hidden">{suffix}</span>
      </>
    );
  }

  return (
    <ul aria-label={label} className="flex flex-col">
      {items.map((c) => {
        const open = c.categoryId === openId;
        const sub = detail(c);
        const foldId = `${id}-${c.categoryId}`;
        return (
          <li key={c.categoryId}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? foldId : undefined}
              onClick={() => onToggle(c.categoryId)}
              className="-mx-3 flex min-h-15 w-[calc(100%+1.5rem)] items-center gap-3.5 rounded-lg px-3 py-2 text-left outline-none transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary"
            >
              <CategoryBadge icon={c.icon} color={c.color} />
              <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
                <span className="truncate font-medium">{categoryLabel(c)}</span>
                {sub ? <span className="truncate text-sm text-text-secondary">{sub}</span> : null}
              </span>
              <span className="num w-13 text-right text-sm text-text-secondary max-md:hidden">{formatPct(c.share)}</span>
              <span className="num shrink-0 whitespace-nowrap">{formatBrl(c.totalCents)}</span>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "size-5 shrink-0 text-text-secondary transition-transform duration-(--motion-slow) ease-(--ease-editorial)",
                  open && "rotate-180",
                )}
              />
            </button>
            {open ? <CategoryTransactions id={foldId} label={`Lançamentos de ${c.name}`} categoryId={c.categoryId} period={period} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

function CategoryTransactions({ id, label, categoryId, period }: { id: string; label: string; categoryId: string; period: Period }) {
  const sheet = useTransactionSheet();
  const q = useTransactions(period.year === undefined ? { month: period.month, categoryId } : { year: period.year, categoryId });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div id={id} className="animate-in pb-4 duration-(--motion-slow) fade-in-0 slide-in-from-top-1 md:pr-8.5 md:pl-13">
      {q.isPending ? (
        <div role="status" aria-label="Carregando lançamentos" className="flex flex-col gap-4 py-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : null}
      {items.length > 0 ? (
        <ul aria-label={label} className="flex flex-col">
          {items.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => sheet.open(t)}
                className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-4 rounded-md px-2 text-left text-sm text-text-secondary outline-none transition-colors duration-(--motion-fast) hover:bg-surface hover:text-text-primary focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="min-w-0 truncate">
                  {t.occurredOn.slice(8)} {shortMonth(t.occurredOn.slice(0, 7))}, {t.description || t.category.name}
                </span>
                <span className="num shrink-0 whitespace-nowrap text-text-primary">{formatBrl(t.amountCents)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {q.isError ? (
        <LoadError
          message={`Não foi possível carregar ${items.length ? "mais" : "os"} lançamentos.`}
          disabled={q.isFetching}
          onRetry={() => void (items.length ? q.fetchNextPage() : q.refetch())}
        />
      ) : q.hasNextPage ? (
        <Button variant="secondary" className="mt-2" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
          Carregar mais
        </Button>
      ) : null}
    </div>
  );
}
