export type StripShow = "both" | "income" | "expense";

export interface StripGeometry {
  /** Parte da altura reservada às entradas (acima do eixo) e às saídas (abaixo), como `flex-grow`. */
  upGrow: number;
  downGrow: number;
  /** Altura de cada barra em % do seu lado. */
  bars: { up: number; down: number }[];
}

const MIN_HEIGHT = 2; // mês sem valor ainda mostra um traço
const COLLAPSED = 0.0001; // lado oculto; um valor > 0 mantém a transição do flex-grow
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function stripGeometry(items: { incomeCents: number; expenseCents: number }[], show: StripShow): StripGeometry {
  const maxIncome = Math.max(1, ...items.map((i) => i.incomeCents));
  const maxExpense = Math.max(1, ...items.map((i) => i.expenseCents));
  return {
    upGrow: show === "expense" ? COLLAPSED : show === "income" ? 1 : clamp(maxIncome / maxExpense, 0.05, 20),
    downGrow: show === "income" ? COLLAPSED : 1,
    bars: items.map((i) => ({
      up: Math.max(MIN_HEIGHT, (i.incomeCents / maxIncome) * 100),
      down: Math.max(MIN_HEIGHT, (i.expenseCents / maxExpense) * 100),
    })),
  };
}
