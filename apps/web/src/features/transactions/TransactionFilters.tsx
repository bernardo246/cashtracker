"use client";

import type { TransactionType } from "@cash/shared";
import { chipClass } from "@/components/chip";
import { Segmented } from "@/components/segmented";
import { CategoryIcon } from "./category-icon";

export interface FilterCategory {
  id: string;
  name: string;
  icon: string;
}

interface TransactionFiltersProps {
  type?: TransactionType;
  categoryId?: string;
  /** Categorias com lançamento no mês. */
  categories: FilterCategory[];
  onTypeChange: (type: TransactionType | undefined) => void;
  onCategoryChange: (categoryId: string | undefined) => void;
}

const TYPES = [
  { value: "all", label: "Todos" },
  { value: "income", label: "Entradas" },
  { value: "expense", label: "Saídas" },
] as const;

export function TransactionFilters({ type, categoryId, categories, onTypeChange, onCategoryChange }: TransactionFiltersProps) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <Segmented
        label="Tipo"
        options={TYPES}
        value={type ?? "all"}
        onChange={(v) => onTypeChange(v === "all" ? undefined : v)}
        className="md:self-start"
      />
      {/* no celular as categorias rolam para o lado, até a borda da tela */}
      <div
        role="group"
        aria-label="Categoria"
        className="-mx-(--page-gutter) flex min-w-0 gap-2 overflow-x-auto px-(--page-gutter) py-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
      >
        {categories.map((c) => {
          const on = c.id === categoryId;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => onCategoryChange(on ? undefined : c.id)} className={chipClass(on, "max-w-60")}>
              <CategoryIcon name={c.icon} className="size-4 shrink-0" />
              <span className="truncate">{c.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
