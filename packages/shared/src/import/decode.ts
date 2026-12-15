/** Bytes do arquivo → texto: UTF-8 estrito; se falhar, Windows-1252 (comum em bancos brasileiros). Sem BOM. */
export function decodeStatementBytes(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return text.replace(/^\uFEFF/, "");
}
