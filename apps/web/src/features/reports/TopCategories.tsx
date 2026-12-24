"use client";

import { formatBrl } from "@cash/shared";
import Link from "next/link";
import { LoadError, RowsSkeleton } from "@/components/list-states";
import type { Period } from "@/features/period/period";
import { CategoryBadge } from "@/features/transactions/CategoryBadge";
import { cn } from "@/lib/utils";
import { CategoryRibbon } from "./CategoryRibbon";
import { categoryLabel, formatPct } from "./format";
import { useByCategory } from "./queries";
import { SectionHeader } from "./SectionHeader";

const TITLE = "Para onde foi";
const MAX = 6;

/** As maiores categorias de gasto do mês; tocar em uma abre Gastos já nela. */
export function TopCategories({ period, periodText, href }: { period: Period; periodText: string; href: string }) {
  const q = useByCategory("expense", { month: period.month });
  return (
    <section aria-busy={q.isPlaceholderData} className="flex min-w-0 flex-col gap-4">
      <SectionHeader title={TITLE} href={href} link="Ver gastos" />
      {q.isPending ? (
        <RowsSkeleton label="Carregando categorias" />
      ) : q.isError ? (
        <LoadError message="Não foi possível carregar as categorias." onRetry={() => void q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <p className="py-4 text-text-secondary">Nenhum gasto em {periodText}.</p>
      ) : (
        <div className={cn("flex flex-col gap-4 transition-opacity duration-(--motion-normal)", q.isPlaceholderData && "opacity-50")}>
          <CategoryRibbon items={q.data.items} />
          <ul aria-label={TITLE} className="flex flex-col">
            {q.data.items.slice(0, MAX).map((c) => (
              <li key={c.categoryId}>
                <Link
                  href={`/gastos?mes=${period.month}&categoria=${c.categoryId}`}
                  className="-mx-3 flex min-h-15 items-center gap-3.5 rounded-lg px-3 py-2 outline-none transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <CategoryBadge icon={c.icon} color={c.color} />
                  <span className="min-w-0 flex-1 truncate font-medium">{categoryLabel(c)}</span>
                  <span className="num w-13 text-right text-sm text-text-secondary max-md:hidden">{formatPct(c.share)}</span>
                  <span className="num whitespace-nowrap">{formatBrl(c.totalCents)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
