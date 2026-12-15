import { isValidIsoDate } from "../dates.js";
import { MAX_AMOUNT_CENTS } from "../money.js";
import type { ParsedRow } from "../schemas/imports.js";
import { isBalanceLine, sanitizeText } from "./text.js";

/** Centavos com sinal a partir de TRNAMT ("-123.45", "89,90", "1500"); null se inválido. */
function trnAmountCents(raw: string): number | null {
  const s = raw.trim().replace(",", ".");
  const m = /^([+-]?)(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > MAX_AMOUNT_CENTS) return null;
  return m[1] === "-" ? -cents : cents;
}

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
    const description = sanitizeText(f.get("MEMO") || f.get("NAME") || "");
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
