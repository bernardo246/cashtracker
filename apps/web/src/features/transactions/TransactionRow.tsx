"use client";

import { formatBrl, shiftDay, todaySaoPaulo, type TransactionDto } from "@cash/shared";
import { cn } from "@/lib/utils";
import { CategoryBadge } from "./CategoryBadge";

/** Valor com sinal colado: "+R$ 10,00" ou "−R$ 45,90". */
export function signed(cents: number): string {
  if (cents === 0) return formatBrl(0);
  return `${cents > 0 ? "+" : "−"}${formatBrl(Math.abs(cents))}`;
}

const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "Hoje", "Ontem", "19 de dezembro" ou, em outro ano, "19 de dezembro de 2025". */
export function relativeDay(iso: string): string {
  const today = todaySaoPaulo();
  if (iso === today) return "Hoje";
  if (iso === shiftDay(today, -1)) return "Ontem";
  const fmt = iso.slice(0, 4) === today.slice(0, 4) ? dayMonth : dayMonthYear;
  return fmt.format(new Date(`${iso}T00:00:00Z`));
}

interface TransactionRowProps {
  transaction: TransactionDto;
  onSelect: (t: TransactionDto) => void;
  /** O que aparece abaixo do título. */
  detail: "category" | "date";
}

/** Item de lançamento (um `<li>`), compartilhado entre a lista do mês e a Visão geral. */
export function TransactionRow({ transaction: t, onSelect, detail }: TransactionRowProps) {
  const title = t.description || t.category.name;
  // sem descrição o título já é a categoria: não repete
  const sub = detail === "date" ? relativeDay(t.occurredOn) : t.description ? t.category.name : null;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(t)}
        className="-mx-3 flex min-h-15 w-[calc(100%+1.5rem)] items-center gap-3.5 rounded-lg px-3 py-2 text-left outline-none transition-colors duration-(--motion-fast) hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary"
      >
        <CategoryBadge icon={t.category.icon} color={t.category.color} />
        <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
          <span className="truncate font-medium">{title}</span>
          {sub ? <span className="truncate text-sm text-text-secondary">{sub}</span> : null}
        </span>
        <span data-amount className={cn("num shrink-0 whitespace-nowrap", t.type === "income" ? "text-success" : "text-text-primary")}>
          <span className="sr-only">{t.type === "income" ? "Entrada" : "Saída"}</span>
          {signed(t.type === "income" ? t.amountCents : -t.amountCents)}
        </span>
      </button>
    </li>
  );
}
