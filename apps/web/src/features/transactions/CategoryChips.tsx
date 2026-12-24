import type { CategoryDto } from "@cash/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { CategoryIcon } from "./category-icon";

export interface CategoryChipsProps {
  categories: CategoryDto[];
  value: string | null;
  onChange: (id: string) => void;
  loading?: boolean;
  error?: string;
}

/** Grade de categorias para escolher uma. */
export function CategoryChips({ categories, value, onChange, loading, error }: CategoryChipsProps) {
  return (
    <div className="flex flex-col gap-2">
      {loading ? (
        <div role="status" aria-label="Carregando categorias" className="grid grid-cols-3 gap-2">
          {Array.from({ length: 9 }, (_, i) => (
            <Skeleton key={i} className="h-[66px] rounded-lg md:h-19" />
          ))}
        </div>
      ) : (
        <div role="radiogroup" aria-label="Categoria" aria-describedby={error ? "category-error" : undefined} className="grid grid-cols-3 gap-2">
          {categories.map((c) => {
            const checked = c.id === value;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => onChange(c.id)}
                className={cn(
                  "flex min-h-[66px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-2 text-[13px] leading-tight outline-none transition-colors duration-(--motion-normal) focus-visible:ring-2 focus-visible:ring-primary md:min-h-19",
                  checked ? "border-primary bg-surface-elevated text-text-primary" : "border-transparent bg-surface text-text-secondary hover:bg-surface-elevated",
                )}
              >
                <span style={{ color: c.color }}>
                  <CategoryIcon name={c.icon} className="size-5" />
                </span>
                <span className="line-clamp-2 max-w-full text-center break-words">{c.name}</span>
              </button>
            );
          })}
        </div>
      )}
      {error ? (
        <p id="category-error" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
