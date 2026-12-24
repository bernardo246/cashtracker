import { formatBrl } from "@cash/shared";
import type { ReactNode } from "react";
import { BigAmount } from "@/components/big-amount";

interface PeriodHeaderProps {
  title: string;
  /** Texto do valor grande; "—" enquanto não há dado do período. */
  amount: string;
  tone?: "income" | "expense" | "neutral";
  note?: ReactNode;
  /** O que fica à direita no computador e abaixo no celular. */
  aside?: ReactNode;
  testId?: string;
}

/** Topo das telas de período: rótulo, valor grande, uma frase e um complemento ao lado. */
export function PeriodHeader({ title, amount, tone, note, aside, testId }: PeriodHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 lg:min-h-28">
      <div className="min-w-0 grow basis-80">
        <h1 className="font-medium text-text-secondary lg:text-lg">{title}</h1>
        <BigAmount text={amount} tone={tone} data-testid={testId} />
        <p className="min-h-[1.5em] text-sm text-text-secondary">{note}</p>
      </div>
      {aside}
    </header>
  );
}

const money = (cents: number | undefined) => (cents === undefined ? "—" : formatBrl(cents));

/** Entrou e Saiu do mês. `undefined` = ainda sem dado. */
export function FlowTotals({ incomeCents, expenseCents }: { incomeCents?: number; expenseCents?: number }) {
  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-2 lg:gap-x-10 lg:pb-2.5">
      <div>
        <dt className="text-sm text-text-secondary">Entrou</dt>
        <dd data-testid="income" className="num text-lg tracking-[-0.02em] whitespace-nowrap text-success lg:text-[22px]">
          {money(incomeCents)}
        </dd>
      </div>
      <div>
        <dt className="text-sm text-text-secondary">Saiu</dt>
        <dd data-testid="expense" className="num text-lg tracking-[-0.02em] whitespace-nowrap text-danger lg:text-[22px]">
          {money(expenseCents)}
        </dd>
      </div>
    </dl>
  );
}
