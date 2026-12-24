import { cn } from "@/lib/utils";

interface CategoryRibbonProps {
  items: { categoryId: string; color: string; totalCents: number }[];
  /** Categoria aberta: as outras ficam apagadas. */
  activeId?: string;
  tall?: boolean;
}

/** Faixa única dividida pelas cores das categorias. Decorativa: os valores estão na lista ao lado. */
export function CategoryRibbon({ items, activeId, tall = false }: CategoryRibbonProps) {
  return (
    <div aria-hidden="true" className={cn("flex gap-0.5 overflow-hidden", tall ? "h-14 rounded-lg" : "h-4 rounded-sm")}>
      {items.map((i) => (
        <span
          key={i.categoryId}
          data-segment={i.categoryId}
          className="min-w-0 transition-[flex-grow,opacity] duration-(--motion-slow) ease-(--ease-editorial)"
          style={{ background: i.color, flex: `${i.totalCents} 1 0px`, opacity: activeId && activeId !== i.categoryId ? 0.25 : 1 }}
        />
      ))}
    </div>
  );
}
