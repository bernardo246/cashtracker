import { useSyncExternalStore } from "react";

/** Como o gráfico dos meses aparece. A escolha é do aparelho: fica no navegador, não na conta. */
export const CHART_STYLES = [
  { value: "fita", label: "Fita" },
  { value: "linha", label: "Barras e linha" },
  { value: "classico", label: "Clássico" },
] as const;

export type ChartStyle = (typeof CHART_STYLES)[number]["value"];

export const CHART_STYLE_KEY = "cash-tracker:estilo-dos-graficos";
const DEFAULT: ChartStyle = "fita";

const listeners = new Set<() => void>();
/** Só quando o navegador bloqueia o armazenamento: a escolha vale até fechar o app. */
let memory: ChartStyle | null = null;

function read(): ChartStyle {
  if (memory) return memory;
  try {
    const saved = localStorage.getItem(CHART_STYLE_KEY);
    return CHART_STYLES.find((s) => s.value === saved)?.value ?? DEFAULT;
  } catch {
    return DEFAULT;
  }
}

export function setChartStyle(style: ChartStyle): void {
  try {
    localStorage.setItem(CHART_STYLE_KEY, style);
    memory = null;
  } catch {
    memory = style;
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CHART_STYLE_KEY || e.key === null) notify();
  };
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function useChartStyle(): ChartStyle {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}
