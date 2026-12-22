import type { TransactionType } from "@cash/shared";

export interface DupCandidate { occurredOn: string; amountCents: number; type: TransactionType; sourceKey: string; externalId: string | null }
export interface ExistingTx { id: string; occurredOn: string; amountCents: number; type: TransactionType; sourceKey: string | null; externalId: string | null }

/**
 * Possíveis duplicados (spec §6 e §13.8): primeiro por FITID, depois por data+valor+tipo com a mesma chave
 * (ou existente digitado à mão, sem chave). Cada existente casa com no máximo uma linha; linhas do próprio
 * arquivo nunca casam entre si.
 */
export function markDuplicates(rows: DupCandidate[], existing: ExistingTx[]): boolean[] {
  const used = new Set<string>();
  const result = rows.map(() => false);
  rows.forEach((r, i) => {
    if (!r.externalId) return;
    const hit = existing.find((e) => !used.has(e.id) && e.externalId === r.externalId);
    if (hit) { used.add(hit.id); result[i] = true; }
  });
  rows.forEach((r, i) => {
    if (result[i]) return;
    const hit = existing.find((e) =>
      !used.has(e.id) && e.occurredOn === r.occurredOn && e.amountCents === r.amountCents && e.type === r.type &&
      (e.sourceKey === null || e.sourceKey === r.sourceKey));
    if (hit) { used.add(hit.id); result[i] = true; }
  });
  return result;
}
