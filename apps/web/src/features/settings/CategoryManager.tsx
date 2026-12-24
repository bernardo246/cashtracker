"use client";

import type { TransactionType } from "@cash/shared";
import { Plus } from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/components/list-states";
import { Segmented } from "@/components/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryBadge } from "@/features/transactions/CategoryBadge";
import { cn } from "@/lib/utils";
import { CategoryEditor } from "./CategoryEditor";
import { useManagedCategories } from "./queries";

const TYPES = [
  { value: "expense", label: "Saídas" },
  { value: "income", label: "Entradas" },
] as const;
const NEW = "new";

const tileClass = (on: boolean) =>
  cn(
    "flex min-h-16 min-w-0 items-center gap-3 rounded-lg border p-3 text-left text-sm font-medium outline-none transition-colors duration-(--motion-normal) focus-visible:ring-2 focus-visible:ring-primary",
    on ? "border-primary bg-surface-elevated" : "border-transparent bg-surface hover:bg-surface-elevated",
  );

export function CategoryManager() {
  const [type, setType] = useState<TransactionType>("expense");
  /** Categoria em edição, NEW para uma nova, ou nenhuma. */
  const [editing, setEditing] = useState<string | null>(null);
  const query = useManagedCategories(type);
  const category = query.data?.find((c) => c.id === editing);
  const toggle = (id: string) => setEditing((current) => (current === id ? null : id));

  return (
    <section aria-labelledby="categories-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="categories-title" className="text-lg font-semibold tracking-[-0.01em]">
          Categorias
        </h2>
        <Segmented
          label="Tipo de categoria"
          options={TYPES}
          value={type}
          onChange={(t) => {
            setType(t);
            setEditing(null);
          }}
        />
      </div>

      {query.isError ? (
        <LoadError message="Não foi possível carregar as categorias." onRetry={() => void query.refetch()} />
      ) : (
        <div
          {...(query.isPending ? { role: "status", "aria-label": "Carregando categorias" } : {})}
          className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3"
        >
          {query.isPending
            ? Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-16 rounded-lg" />)
            : query.data.map((c) => (
                <button key={c.id} type="button" aria-pressed={editing === c.id} onClick={() => toggle(c.id)} className={tileClass(editing === c.id)}>
                  <CategoryBadge icon={c.icon} color={c.color} />
                  <span className={cn("line-clamp-2 min-w-0 break-words", c.archived && "text-text-secondary")}>
                    {c.name}
                    {c.archived ? " (arquivada)" : ""}
                  </span>
                </button>
              ))}
          {query.isPending ? null : (
            <button type="button" aria-pressed={editing === NEW} onClick={() => toggle(NEW)} className={tileClass(editing === NEW)}>
              <span className="flex size-9.5 shrink-0 items-center justify-center rounded-[10px] border border-dashed border-text-muted text-text-secondary">
                <Plus className="size-5" aria-hidden="true" />
              </span>
              Nova categoria
            </button>
          )}
        </div>
      )}

      {editing === NEW || category ? (
        <CategoryEditor key={editing} type={type} category={category} onClose={() => setEditing(null)} />
      ) : null}
    </section>
  );
}
