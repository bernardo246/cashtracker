import { MAX_AMOUNT_CENTS } from "../money.js";

/** Tokens de valor pt-BR dentro de uma linha: `48,90`, `-R$ 1.234,56`, `48,90 D`, `48,90-`, `(48,90)`. Sempre com vírgula decimal. */
export const AMOUNT_TOKEN =
  /(?<![\d.,])\(?(?:[-−]\s?)?(?:R\$\s?)?(?:[-−]\s?)?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?![\d,])(?:\s?[DC](?![\p{L}\d])|[-−](?![\d\p{L}]))?\)?/gu;

const FULL = /^(\(?)\s*(-?)\s*(?:R\$)?\s*(-?)\s*((?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*(-|[DC])?\s*(\)?)$/i;

/** Valor de extrato em centavos COM sinal; `null` se inválido, zero ou acima do teto. Negativo: `-` antes ou depois, `D`, ou entre parênteses. */
export function parseStatementAmount(token: string): number | null {
  const m = FULL.exec(token.trim().replace(/−/g, "-"));
  if (!m) return null;
  const [, open, minusA, minusB, body = "", tail, close] = m;
  const [intPart = "", decPart = ""] = body.replace(/\./g, "").split(",");
  const cents = Number(intPart) * 100 + Number(decPart);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > MAX_AMOUNT_CENTS) return null;
  const negative = minusA === "-" || minusB === "-" || tail === "-" || tail?.toUpperCase() === "D" || (open === "(" && close === ")");
  return negative ? -cents : cents;
}

/** Célula de uma coluna de valor já reconhecida: além do pt-BR, aceita `0,00`, ponto decimal, inteiro e um dígito decimal. */
export function parseCellAmount(cell: string): number | null {
  const br = parseStatementAmount(cell);
  if (br !== null) return br;
  const s = cell.replace(/−/g, "-").replace(/R\$|\s/g, "");
  const m = /^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(s) ?? /^(-?)(\d{1,3}(?:,\d{3})+|\d+)\.(\d{1,2})$/.exec(s);
  if (!m) return null;
  const cents = Number(m[2]!.replace(/[.,]/g, "")) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > MAX_AMOUNT_CENTS) return null;
  return m[1] && cents ? -cents : cents;
}

/** Parece dinheiro (tem centavos)? Usado para ACHAR a coluna: números inteiros podem ser só o nº do documento. */
export const looksLikeMoney = (cell: string): boolean => /[.,]\d{2}\D*$/.test(cell.trim()) && parseCellAmount(cell) !== null;
