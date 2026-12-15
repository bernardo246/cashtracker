import { redactPersonalData } from "./redact.js";
import { sanitizeText } from "./text.js";

const MARK = "[removido]";

export type RedactionPart = { kind: "same"; text: string } | { kind: "removed"; text: string; replacement: string };
export interface RedactionDiff { before: string; after: string; changed: boolean; parts: RedactionPart[] }

/** Antes/depois da remoção de dados pessoais, com os trechos removidos separados (para a prévia local). */
export function redactionDiff(input: string): RedactionDiff {
  const before = sanitizeText(input);
  const after = redactPersonalData(before);
  if (after === before) return { before, after, changed: false, parts: before ? [{ kind: "same", text: before }] : [] };

  const pieces = after.split(MARK);
  const parts: RedactionPart[] = [];
  let cursor = 0;
  for (let k = 0; k < pieces.length; k++) {
    const piece = pieces[k]!;
    // o último pedaço vazio significa que a remoção vai até o fim da linha
    const at = k === 0 ? 0 : piece === "" && k === pieces.length - 1 ? before.length : before.indexOf(piece, cursor + 1);
    if (at < cursor || (k === 0 && !before.startsWith(piece))) {
      return { before, after, changed: true, parts: [{ kind: "removed", text: before, replacement: after }] };
    }
    if (k > 0) parts.push({ kind: "removed", text: before.slice(cursor, at), replacement: MARK });
    if (piece) parts.push({ kind: "same", text: piece });
    cursor = at + piece.length;
  }
  return { before, after, changed: true, parts };
}
