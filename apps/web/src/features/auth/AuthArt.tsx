import { cn } from "@/lib/utils";

// [entradas, saídas] em % do lado: desenho decorativo, sem dado de ninguém
const BARS = [
  [57, 80], [68, 74], [58, 77], [73, 76], [65, 88], [58, 75], [79, 100], [58, 76], [66, 78], [70, 77], [57, 92], [100, 74],
] as const;

/** Arte das telas de entrada: uma fita de meses. Ao lado do formulário no computador; faixa no topo no celular. */
export function AuthArt() {
  return (
    <div
      aria-hidden="true"
      className="flex h-[calc(168px+env(safe-area-inset-top))] shrink-0 items-center gap-2.5 overflow-hidden bg-surface px-4 pt-[env(safe-area-inset-top)] lg:order-last lg:h-auto lg:gap-[2.4%] lg:px-[6%] lg:pt-0"
    >
      {BARS.map(([up, down], i) => (
        <div key={i} className={cn("flex h-[72%] flex-1 flex-col lg:max-h-[640px]", i < BARS.length - 1 && "opacity-[0.32]")}>
          <span className="flex min-h-0 basis-0 items-end" style={{ flexGrow: 1.6 }}>
            <span className="w-full rounded-t bg-success" style={{ height: `${up}%` }} />
          </span>
          <span className="h-[3px] shrink-0" />
          <span className="flex min-h-0 basis-0 items-start" style={{ flexGrow: 1 }}>
            <span className="w-full rounded-b bg-danger" style={{ height: `${down}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}
