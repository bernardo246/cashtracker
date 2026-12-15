import { normalizeText } from "./text.js";

/** Prefixos genéricos removidos do início da chave (o que sobra identifica quem recebeu/pagou). */
export const GENERIC_PREFIXES: readonly string[] = [
  "COMPRA NO DEBITO", "NO ESTABELECIMENTO", "PIX ENVIADO", "PIX RECEBIDO", "COMPRA CARTAO", "PAG BOLETO", "TED", "DOC",
];

/** Descrição normalizada para casar lançamentos parecidos (§5 da spec). Pode ser "". */
export function sourceKey(description: string): string {
  let s = normalizeText(description)
    .replace(/\b\d{2}\/\d{2}(?:\/\d{2,4})?\b/g, " ")
    .replace(/\b\d{2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/\d{3,}/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of GENERIC_PREFIXES) {
      if (s === p || s.startsWith(`${p} `)) {
        s = s.slice(p.length).trim();
        changed = true;
      }
    }
  }
  return s;
}
