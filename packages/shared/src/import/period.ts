import { isValidIsoDate } from "../dates.js";

const iso = (d: string, m: string, y: string) => `${y}-${m}-${d}`;

/** `dd/mm` ou `dd/mm/aaaa` → data ISO dentro de [from, to]; senão `null` (spec §13.4). */
export function resolveDayMonth(dayMonth: string, periodFrom: string, periodTo: string): string | null {
  const m = /^(\d{2})\/(\d{2})(?:\/(\d{4}|\d{2}))?$/.exec(dayMonth.trim());
  if (!m) return null;
  const [, dd = "", mm = "", yRaw] = m;
  let year: string;
  if (yRaw) year = yRaw.length === 2 ? `20${yRaw}` : yRaw;
  else {
    const fromY = periodFrom.slice(0, 4);
    const toY = periodTo.slice(0, 4);
    year = fromY < toY && mm < periodFrom.slice(5, 7) ? toY : fromY;
  }
  const out = iso(dd, mm, year);
  if (!isValidIsoDate(out) || out < periodFrom || out > periodTo) return null;
  return out;
}

const RANGE = /(\d{2})[/-](\d{2})[/-](\d{4})[\s_-]*(?:a|até|ate|-)[\s_-]*(\d{2})[/-](\d{2})[/-](\d{4})/i;

/** Período do extrato a partir do texto e/ou do nome do arquivo. */
export function findPeriod(text: string): { from: string; to: string } | null {
  const r = RANGE.exec(text);
  if (r) {
    const from = iso(r[1]!, r[2]!, r[3]!);
    const to = iso(r[4]!, r[5]!, r[6]!);
    if (isValidIsoDate(from) && isValidIsoDate(to) && from <= to) return { from, to };
  }
  const dates = [...text.matchAll(/(?<!\d)(\d{2})\/(\d{2})\/(\d{4})(?!\d)/g)]
    .map((m) => iso(m[1]!, m[2]!, m[3]!))
    .filter(isValidIsoDate)
    .sort();
  return dates.length ? { from: dates[0]!, to: dates[dates.length - 1]! } : null;
}
