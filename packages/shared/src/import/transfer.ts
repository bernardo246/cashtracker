import { normalizeText } from "./text.js";

const PATTERNS = [
  /\bTRANSF ENTRE CONTAS\b/, /\bTRANSFERENCIA ENTRE CONTAS\b/, /\bPAGAMENTO FATURA\b/, /\bPAG FATURA\b/,
  /\bPGTO CARTAO\b/, /\bFATURA (DO )?CARTAO\b/, /\bAPLICACAO\b/, /\bRESGATE\b/,
];

const word = (text: string, w: string) => ` ${text} `.includes(` ${w} `);

/** Transferência entre contas próprias, fatura de cartão ou investimento (spec §6.1). */
export function isTransferLike(description: string, userName: string): boolean {
  const d = normalizeText(description).replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ");
  if (PATTERNS.some((p) => p.test(d))) return true;
  const tokens = normalizeText(userName).split(" ").filter((t) => /^[A-Z]{3,}$/.test(t));
  if (tokens.length < 2 || !/\b(PIX|TED)\b/.test(d)) return false;
  return word(d, tokens[0]!) && word(d, tokens[tokens.length - 1]!);
}
