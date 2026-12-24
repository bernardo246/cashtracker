import type { ByCategoryReport } from "@cash/shared";

/** Percentual inteiro para listas; o que existe nunca vira "0%". */
export function formatPct(share: number): string {
  const n = Math.round(share * 100);
  return n === 0 && share > 0 ? "<1%" : `${n}%`;
}

export function categoryLabel(item: ByCategoryReport["items"][number]): string {
  return item.archived ? `${item.name} (arquivada)` : item.name;
}
