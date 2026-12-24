import { cn } from "@/lib/utils";

/** Botão em pílula de filtro ou escolha rápida; o ativo inverte as cores. */
export function chipClass(on: boolean, className?: string): string {
  return cn(
    "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-(--radius-pill) border px-3.5 text-sm outline-none transition-colors duration-(--motion-normal) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    on ? "border-text-primary bg-text-primary text-background" : "border-border text-text-secondary hover:text-text-primary",
    className,
  );
}
