import { formatBrl } from "@cash/shared";
import { monthName } from "@/features/period/period";

export interface Comparison {
  text: string;
  /** Final da frase, que some onde falta espaço: " que em novembro". */
  suffix: string;
}

/** Diferença para o mês anterior. Quem chama só compara quando o mês anterior tem algum registro. */
export function compare(current: number, previous: number, previousMonth: string): Comparison {
  const diff = current - previous;
  if (diff === 0) return { text: `Igual a ${monthName(previousMonth)}`, suffix: "" };
  return { text: `${formatBrl(Math.abs(diff))} a ${diff > 0 ? "mais" : "menos"}`, suffix: ` que em ${monthName(previousMonth)}` };
}
