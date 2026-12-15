// Saneamento e normalização de texto vindo de extratos (conteúdo de terceiros, tratado como hostil).

// Controles C0 (tab/LF/CR viram espaço antes), DEL e C1; largura zero; direção de texto; BOM.
const STRIP_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x00, 0x1f], [0x7f, 0x9f], [0x200b, 0x200d], [0x202a, 0x202e], [0x2066, 0x2069], [0xfeff, 0xfeff],
];
const isStripped = (cp: number) => STRIP_RANGES.some(([a, b]) => cp >= a && cp <= b);

/** Remove caracteres de controle, de direção de texto e de largura zero; NFC; espaços colapsados. */
export function sanitizeText(s: string): string {
  let out = "";
  for (const ch of s.replace(/[\t\n\r]/g, " ")) if (!isStripped(ch.codePointAt(0)!)) out += ch;
  return out.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** `sanitizeText` + maiúsculas e sem acento. */
export function normalizeText(s: string): string {
  return sanitizeText(s).normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC").toUpperCase();
}

/** Linha de saldo (saldo anterior, do dia, total, disponível, final): nunca é movimentação. */
export function isBalanceLine(description: string): boolean {
  const n = normalizeText(description);
  return /^SALDO\b/.test(n) || /\bSALDO (ANTERIOR|DO DIA|TOTAL|DISPONIVEL|FINAL)\b/.test(n);
}
