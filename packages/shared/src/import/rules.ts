import type { TransactionType } from "../categories.js";
import { normalizeText } from "./text.js";

/** Palavra-chave → nome de uma categoria padrão (spec §5). Só vale se o usuário tiver essa categoria ativa. */
export const CATEGORY_RULES: readonly { keywords: readonly string[]; category: string; type: TransactionType }[] = [
  { keywords: ["IFOOD", "RAPPI"], category: "Delivery", type: "expense" },
  { keywords: ["UBER", "99APP", "99 POP"], category: "Transporte", type: "expense" },
  { keywords: ["POSTO", "SHELL", "IPIRANGA"], category: "Combustível", type: "expense" },
  { keywords: ["NETFLIX", "SPOTIFY"], category: "Assinaturas", type: "expense" },
  { keywords: ["SALARIO", "FOLHA"], category: "Salário", type: "income" },
];

/** Nome da categoria padrão cuja palavra-chave aparece como palavra inteira; `null` se nenhuma. */
export function matchRule(description: string, type: TransactionType): string | null {
  const d = ` ${normalizeText(description).replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ")} `;
  return CATEGORY_RULES.find((r) => r.type === type && r.keywords.some((k) => d.includes(` ${k} `)))?.category ?? null;
}
