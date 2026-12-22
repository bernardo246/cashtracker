import { isValidIsoDate } from "../dates.js";
import { MAX_AMOUNT_CENTS } from "../money.js";
import type { ParsedRow } from "../schemas/imports.js";
import { isBalanceLine, sanitizeText } from "./text.js";

/**
 * Centavos com sinal a partir de TRNAMT. O padrão é ponto decimal, mas bancos escrevem "89,90" e "1.234,56":
 * o último separador é o decimal. Frações de centavo e "1.234" (milhar ou decimal?) são ambíguos → null.
 */
function trnAmountCents(raw: string): number | null {
  const s = raw.replace(/\s/g, "");
  const m = /^([+-]?)(\d+|\d{1,3}(?:\.\d{3})+(?=,)|\d{1,3}(?:,\d{3})+(?=\.))(?:[.,](\d+))?$/.exec(s);
  if (!m) return null;
  const frac = m[3] ?? "";
  if (frac.length === 3 || /[1-9]/.test(frac.slice(2))) return null;
  const cents = Number(m[2]!.replace(/[.,]/g, "")) * 100 + Number(frac.slice(0, 2).padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > MAX_AMOUNT_CENTS) return null;
  return m[1] === "-" ? -cents : cents;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decodeEntities = (s: string) =>
  s.replace(/&(?:#(\d{1,6})|([a-z]{2,4}));/gi, (all, code: string | undefined, name: string | undefined) =>
    code ? String.fromCodePoint(Math.min(Number(code), 0x10ffff)) : (ENTITIES[name!.toLowerCase()] ?? all));

function fields(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of block.matchAll(/<([A-Z0-9.]+)>([^<\r\n]*)/gi)) {
    const tag = m[1]!.toUpperCase();
    if (!map.has(tag)) map.set(tag, m[2]!.trim());
  }
  return map;
}

/** Lê os STMTTRN de um OFX 1.x (SGML, tags abertas) ou 2.x (tags fechadas), conta e cartão. */
export function parseOfx(text: string): { rows: ParsedRow[]; skipped: number } {
  const rows: ParsedRow[] = [];
  let skipped = 0;
  for (const chunk of text.split(/<STMTTRN>/i).slice(1)) {
    const block = chunk.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]!;
    const f = fields(block);
    const d = /^(\d{4})(\d{2})(\d{2})/.exec(f.get("DTPOSTED") ?? "");
    const occurredOn = d ? `${d[1]}-${d[2]}-${d[3]}` : "";
    const cents = trnAmountCents(f.get("TRNAMT") ?? "");
    const description = sanitizeText(decodeEntities(f.get("MEMO") || f.get("NAME") || ""));
    if (!isValidIsoDate(occurredOn) || cents === null || cents === 0 || !description || isBalanceLine(description)) {
      skipped += 1;
      continue;
    }
    const fitid = (f.get("FITID") ?? "").slice(0, 255);
    rows.push({
      occurredOn,
      description: description.slice(0, 500),
      amountCents: Math.abs(cents),
      type: cents < 0 ? "expense" : "income",
      externalId: fitid || null,
      origin: "ofx",
    });
  }
  return { rows, skipped };
}
