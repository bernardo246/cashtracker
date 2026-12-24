import Link from "next/link";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Com `href` a opção é um link de navegação; sem ele, um botão. */
  href?: string;
}

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange?: (value: T) => void;
  className?: string;
}

/** Opções lado a lado; o fundo da ativa desliza de uma para a outra. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  const active = options.findIndex((o) => o.value === value);
  const item = (on: boolean) =>
    cn(
      "relative inline-flex min-h-11 items-center justify-center rounded-md px-4.5 text-sm font-medium whitespace-nowrap outline-none transition-colors duration-(--motion-normal) focus-visible:ring-2 focus-visible:ring-primary",
      on ? "text-text-primary" : "text-text-secondary hover:text-text-primary",
    );
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("relative grid shrink-0 auto-cols-fr grid-flow-col rounded-lg bg-surface p-1", className)}
    >
      {active >= 0 ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-1 rounded-md bg-surface-elevated transition-transform duration-(--motion-slow) ease-(--ease-editorial)"
          style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${active * 100}%)` }}
        />
      ) : null}
      {options.map((o, i) =>
        o.href === undefined ? (
          <button key={o.value} type="button" aria-pressed={i === active} onClick={() => onChange?.(o.value)} className={item(i === active)}>
            {o.label}
          </button>
        ) : (
          <Link key={o.value} href={o.href} aria-current={i === active ? "page" : undefined} className={item(i === active)}>
            {o.label}
          </Link>
        ),
      )}
    </div>
  );
}
