"use client";

import type { TransactionDto, TransactionType } from "@cash/shared";
import { useEffect, useMemo, useRef } from "react";
import { LoadError, RowsSkeleton } from "@/components/list-states";
import { Button } from "@/components/ui/button";
import { useTransactions } from "./queries";
import { signed, TransactionRow } from "./TransactionRow";
import { useTransactionSheet } from "./TransactionSheetProvider";

const dayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const weekdayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" });
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

interface DayGroup {
  day: string;
  items: TransactionDto[];
  totalCents: number;
}

function groupByDay(items: TransactionDto[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const t of items) {
    let g = groups[groups.length - 1];
    if (!g || g.day !== t.occurredOn) {
      g = { day: t.occurredOn, items: [], totalCents: 0 };
      groups.push(g);
    }
    g.items.push(t);
    g.totalCents += t.type === "income" ? t.amountCents : -t.amountCents;
  }
  return groups;
}

interface TransactionListProps {
  month: string;
  /** Nome do mês para as frases: "outubro". */
  periodText: string;
  type?: TransactionType;
  categoryId?: string;
  onClearFilters: () => void;
}

export function TransactionList({ month, periodText, type, categoryId, onClearFilters }: TransactionListProps) {
  const sheet = useTransactionSheet();
  const q = useTransactions({ month, type, categoryId });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void fetchNextPage();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, fetchNextPage]);

  const groups = useMemo(() => groupByDay(q.data?.pages.flatMap((p) => p.items) ?? []), [q.data]);

  if (q.isPending) return <RowsSkeleton label="Carregando lançamentos" rows={6} />;
  if (q.isError && !q.data) {
    return <LoadError message="Não foi possível carregar os lançamentos." onRetry={() => void q.refetch()} />;
  }
  if (groups.length === 0) {
    const filtered = type !== undefined || categoryId !== undefined;
    return (
      <div className="flex flex-col items-start gap-4 py-6">
        <p className="text-text-secondary">
          Nenhum lançamento {filtered ? "com esses filtros " : ""}em {periodText}.
        </p>
        {filtered ? (
          <Button variant="secondary" onClick={onClearFilters}>
            Limpar filtros
          </Button>
        ) : (
          <Button onClick={() => sheet.open()}>Registrar lançamento</Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {groups.map((g, i) => (
        <section
          key={g.day}
          className="grid gap-1 border-t border-border pt-4 pb-2 lg:grid-cols-[168px_minmax(0,1fr)] lg:gap-6 lg:py-4"
        >
          <div className="flex items-baseline gap-2.5 lg:flex-col lg:gap-0 lg:pt-2.5">
            <h3 className="flex items-baseline gap-2.5 lg:flex-col lg:gap-0">
              <span className="sr-only">{dayFmt.format(utc(g.day))}</span>
              <span aria-hidden="true" className="num text-2xl leading-none font-medium tracking-[-0.04em] lg:text-[32px]">
                {g.day.slice(8)}
              </span>
              <span aria-hidden="true" className="text-sm text-text-secondary">
                {weekdayFmt.format(utc(g.day))}
              </span>
            </h3>
            <p className="num ml-auto text-sm text-text-secondary lg:ml-0">
              {signed(g.totalCents)}
              {hasNextPage && i === groups.length - 1 && (
                <>
                  <span className="ml-1 font-sans text-xs">(parcial)</span>
                  <span className="sr-only">: faltam lançamentos deste dia na próxima página</span>
                </>
              )}
            </p>
          </div>
          <ul className="flex min-w-0 flex-col">
            {g.items.map((t) => (
              <TransactionRow key={t.id} transaction={t} onSelect={sheet.open} detail="category" />
            ))}
          </ul>
        </section>
      ))}
      {q.isFetchNextPageError && (
        <LoadError
          message="Não foi possível carregar mais lançamentos."
          disabled={isFetchingNextPage}
          onRetry={() => void fetchNextPage()}
        />
      )}
      {hasNextPage && (
        <div ref={sentinel} className="flex justify-center py-4">
          <Button variant="secondary" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
            Carregar mais
          </Button>
        </div>
      )}
    </div>
  );
}
