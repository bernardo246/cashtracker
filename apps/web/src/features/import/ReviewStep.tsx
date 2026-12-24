"use client";

import { formatBrl, type CategoryDto, type SuggestionSource } from "@cash/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Info, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { memo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/features/auth/Field";
import { useCategories } from "@/features/transactions/queries";
import { signed } from "@/features/transactions/TransactionRow";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { ProcessedImport } from "./process-file";
import { useCommitImport } from "./queries";
import { buildReviewRows, summarize, totalsDiff, type ReviewRow } from "./review-state";

const SOURCE_LABEL: Record<SuggestionSource, string> = { historico: "histórico", regra: "regra", ia: "IA", padrao: "padrão" };
const TRANSFER_REASON =
  "Se entrarem, o mesmo dinheiro conta duas vezes: como saída num extrato e entrada no outro, ou como fatura e como as compras dentro dela.";
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Badge({ tone = "muted", title, children }: { tone?: "muted" | "warning"; title?: string; children: ReactNode }) {
  return (
    <span
      title={title}
      className={cn("rounded-sm px-1.5 py-0.5 text-xs", tone === "warning" ? "bg-warning/20 text-warning" : "bg-surface-elevated text-text-secondary")}
    >
      {children}
    </span>
  );
}

const ReviewItem = memo(function ReviewItem({
  row, categories, onChange,
}: {
  row: ReviewRow;
  categories: CategoryDto[] | undefined;
  onChange: (key: number, patch: Partial<Pick<ReviewRow, "included" | "categoryId">>) => void;
}) {
  const [, month, day] = row.occurredOn.split("-");
  const missing = categories !== undefined && !categories.some((c) => c.id === row.categoryId);
  return (
    <li className={cn("flex gap-1 py-3", row.origin === "pdf-ai" && "-mx-3 rounded-lg bg-warning/5 px-3", !row.included && "opacity-60")}>
      <label className="-mt-2.5 -ml-3 flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center self-start">
        <input
          type="checkbox"
          checked={row.included}
          onChange={(e) => onChange(row.key, { included: e.target.checked })}
          aria-label={`Importar ${row.description}`}
          className="size-5 accent-primary"
        />
      </label>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 font-medium break-words">
            <span className="num mr-2 text-sm font-normal text-text-secondary">{`${day}/${month}`}</span>
            <span>{row.description}</span>
          </p>
          <span className={cn("num shrink-0 whitespace-nowrap", row.type === "income" ? "text-success" : "text-text-primary")}>
            {signed(row.type === "income" ? row.amountCents : -row.amountCents)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={`Categoria de ${row.description}`}
            value={row.categoryId}
            onChange={(e) => onChange(row.key, { categoryId: e.target.value })}
            className="h-11 max-w-full rounded-md border border-border bg-surface px-3 text-base outline-none md:text-sm focus-visible:ring-2 focus-visible:ring-primary"
          >
            {missing ? <option value={row.categoryId}>Categoria indisponível</option> : null}
            {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Badge>{SOURCE_LABEL[row.source]}</Badge>
          {row.origin === "pdf-ai" ? <Badge tone="warning" title="A IA leu esta linha do PDF. Confira data e valor.">lido pela IA</Badge> : null}
          {row.duplicate ? <Badge tone="warning" title="Já existe um lançamento parecido.">⚠ possível duplicado</Badge> : null}
          {row.transfer ? <Badge tone="warning" title={TRANSFER_REASON}>transferência/fatura</Badge> : null}
        </div>
      </div>
    </li>
  );
});

/** Revisão obrigatória antes de gravar (spec §9): nada é salvo sem passar por aqui. */
export function ReviewStep({ result, onReset }: { result: ProcessedImport; onReset: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const expense = useCategories("expense");
  const income = useCategories("income");
  const commit = useCommitImport();
  const saving = useRef(false); // S8: trava síncrona; o `disabled` só vale depois do próximo render
  const [rows, setRows] = useState(() => buildReviewRows(result.rows, result.suggestion));
  const [error, setError] = useState<string | null>(null);

  const s = summarize(rows);
  const diff = totalsDiff(result.statedTotals, s, result.typeFilter);
  // estável entre renders: com 1.000 linhas, só a linha alterada renderiza de novo
  const [onChange] = useState(() => (key: number, patch: Partial<ReviewRow>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r))));

  async function save() {
    if (saving.current) return;
    saving.current = true;
    setError(null);
    const chosen = rows.filter((r) => r.included);
    try {
      const { created } = await commit.mutateAsync({
        fileName: result.fileName,
        format: result.format,
        typeFilter: result.typeFilter,
        rows: chosen.map(({ occurredOn, description, amountCents, type, externalId, origin, categoryId }) => ({
          occurredOn, description, amountCents, type, externalId, origin, categoryId,
        })),
      });
      toast.success(plural(created, "lançamento importado", "lançamentos importados"));
      // vai para o mês do extrato: no mês atual, um extrato antigo não apareceria
      const last = chosen.map((r) => r.occurredOn).sort().at(-1)!;
      router.push(`/lancamentos?mes=${last.slice(0, 7)}`);
    } catch (err) {
      saving.current = false;
      setError(err instanceof ApiError ? err.message : "Não foi possível salvar. Tente novamente.");
      // a categoria pode ter sido arquivada ou apagada entre a revisão e o salvar (spec §10)
      void qc.invalidateQueries({ queryKey: ["categories"] });
    }
  }

  return (
    <div className="flex animate-in flex-col gap-5 duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2">
      <section aria-label="Resumo" className="flex flex-col gap-1 text-sm">
        <p className="font-medium">
          {`${plural(s.total, "linha", "linhas")} · ${plural(s.duplicates, "possível duplicado", "possíveis duplicados")} · ${signed(-s.expenseCents)} / ${signed(s.incomeCents)}`}
        </p>
        {result.skipped > 0 ? <p className="text-text-secondary">{plural(result.skipped, "linha ignorada", "linhas ignoradas")}</p> : null}
        {diff.expense !== null ? <p className="text-warning">{`Diferença nas saídas: ${formatBrl(diff.expense)}`}</p> : null}
        {diff.income !== null ? <p className="text-warning">{`Diferença nas entradas: ${formatBrl(diff.income)}`}</p> : null}
        {result.suggestion.aiFailed ? <p className="text-text-secondary">Não foi possível sugerir algumas categorias.</p> : null}
      </section>

      {s.transfers > 0 ? (
        <div role="note" className="flex gap-2.5 rounded-lg bg-warning/10 p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <p>
            <strong>{plural(s.transfers, "linha veio desmarcada", "linhas vieram desmarcadas")}</strong>
            {` porque ${s.transfers === 1 ? "parece transferência" : "parecem transferências"} entre suas contas ou pagamento de fatura do cartão. ${TRANSFER_REASON} Marque só se não for o caso.`}
          </p>
        </div>
      ) : null}

      <ul className="divide-y divide-border border-y border-border">
        {rows.map((r) => (
          <ReviewItem key={r.key} row={r} categories={r.type === "expense" ? expense.data : income.data} onChange={onChange} />
        ))}
      </ul>

      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end md:gap-3">
        <Button variant="ghost" onClick={onReset} disabled={commit.isPending}>Escolher outro arquivo</Button>
        <Button size="pill" onClick={() => void save()} disabled={s.selected === 0 || commit.isPending}>
          {commit.isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
          {`Salvar ${plural(s.selected, "lançamento", "lançamentos")}`}
        </Button>
      </div>
    </div>
  );
}
