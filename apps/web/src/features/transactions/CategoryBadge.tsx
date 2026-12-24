import { CategoryIcon } from "./category-icon";

/** Ícone da categoria sobre um fundo claro da própria cor. */
export function CategoryBadge({ icon, color }: { icon: string; color: string }) {
  return (
    <span
      className="flex size-9.5 shrink-0 items-center justify-center rounded-[10px]"
      style={{ color, backgroundColor: `${color}1f` }}
    >
      <CategoryIcon name={icon} className="size-5" />
    </span>
  );
}
