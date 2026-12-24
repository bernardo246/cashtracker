import { currentMonthSaoPaulo } from "@cash/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { parsePeriod, periodParams, stripWindow, type Period, type StripWindow } from "./period";

export interface UsePeriod {
  period: Period;
  current: string;
  window: StripWindow;
  setPeriod: (p: Period) => void;
}

/** Período escolhido, guardado na URL. `allowYear`: a tela aceita "Ano todo" (Gastos e Entradas). */
export function usePeriod({ allowYear = false }: { allowYear?: boolean } = {}): UsePeriod {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = currentMonthSaoPaulo();
  const parsed = parsePeriod(params, current);
  const period = allowYear || parsed.year === undefined ? parsed : { month: parsed.month };

  function setPeriod(p: Period) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(periodParams(p))) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return { period, current, window: stripWindow(period, current), setPeriod };
}
