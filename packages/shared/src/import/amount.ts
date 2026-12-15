import { MAX_AMOUNT_CENTS } from "../money.js";

/** Tokens de valor pt-BR dentro de uma linha: `48,90`, `-R$ 1.234,56`, `48,90 D`. Sempre com vírgula decimal. */
export const AMOUNT_TOKEN =
  /(?<![\d.,])(?:[-−]\s?)?(?:R\$\s?)?(?:[-−]\s?)?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?![\d,])(?:\s?[DC](?![\p{L}\d]))?/gu;

const FULL = /^(-?)\s*(?:R\$)?\s*(-?)\s*((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*([DC])?$/i;

/** Valor de extrato em centavos COM sinal; `null` se inválido, zero ou acima do teto. `D` = débito (negativo). */
export function parseStatementAmount(token: string): number | null {
  const m = FULL.exec(token.trim().replace(/−/g, "-"));
  if (!m) return null;
  const [, minusA, minusB, body = "", dc] = m;
  const [intPart = "", decPart = ""] = body.replace(/\./g, "").split(",");
  const cents = Number(intPart) * 100 + Number(decPart);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_AMOUNT_CENTS) return null;
  const negative = minusA === "-" || minusB === "-" || dc?.toUpperCase() === "D";
  return negative ? -cents : cents;
}
