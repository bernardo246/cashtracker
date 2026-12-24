import type { ByCategoryReport } from "@cash/shared";

const pct = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatShare(share: number): string {
  return pct.format(share);
}

/** Percentual inteiro para listas; o que existe nunca vira "0%". */
export function formatPct(share: number): string {
  const n = Math.round(share * 100);
  return n === 0 && share > 0 ? "<1%" : `${n}%`;
}

export function categoryLabel(item: ByCategoryReport["items"][number]): string {
  return item.archived ? `${item.name} (arquivada)` : item.name;
}
