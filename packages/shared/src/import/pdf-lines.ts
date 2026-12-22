import type { ParsedRow } from "../schemas/imports.js";
import { AMOUNT_TOKEN, parseStatementAmount } from "./amount.js";
import { resolveDayMonth } from "./period.js";
import { isBalanceLine, normalizeText, sanitizeText } from "./text.js";

export interface PdfTextItem { str: string; x: number; y: number; width: number; page: number }

const Y_TOLERANCE = 2;
const JOIN_GAP = 1;

/** Itens de texto do pdfjs → linhas em ordem de leitura; pedaços colados (kerning) são unidos sem espaço. */
export function reconstructLines(items: PdfTextItem[]): string[] {
  const sorted = items.filter((i) => i.str !== "").sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const groups: PdfTextItem[][] = [];
  for (const it of sorted) {
    const g = groups[groups.length - 1];
    if (g && g[0]!.page === it.page && Math.abs(g[0]!.y - it.y) <= Y_TOLERANCE) g.push(it);
    else groups.push([it]);
  }
  return groups.map((g) => {
    g.sort((a, b) => a.x - b.x);
    let line = g[0]!.str;
    for (let i = 1; i < g.length; i++) {
      const prev = g[i - 1]!;
      line += (g[i]!.x - (prev.x + prev.width) < JOIN_GAP ? "" : " ") + g[i]!.str;
    }
    return sanitizeText(line);
  }).filter(Boolean);
}

const MONTHS = ["JANEIRO", "FEVEREIRO", "MARCO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
const NUMERIC_DATE = /^(\d{2}\/\d{2}(?:\/(?:\d{4}|\d{2}))?)(?![\d/])\s*/;
// "8 de dezembro de 2026", "Segunda, 8 de dezembro" (ano opcional; dia da semana opcional)
const LONG_DATE = /^(?:[A-Z-]+, )?(\d{1,2}) DE ([A-Z]+)(?: DE (\d{4}))?\b\s*/;

/** Data no início da linha → { dayMonth "dd/mm[/aaaa]", resto }. */
function leadingDate(line: string): { dayMonth: string; rest: string } | null {
  const n = NUMERIC_DATE.exec(line);
  if (n) return { dayMonth: n[1]!, rest: line.slice(n[0].length) };
  const l = LONG_DATE.exec(normalizeText(line));
  const month = l ? MONTHS.indexOf(l[2]!) : -1;
  if (!l || month < 0) return null;
  // normalizeText preserva o comprimento aqui (só tira acentos e muda a caixa de uma linha já saneada)
  const dm = `${l[1]!.padStart(2, "0")}/${String(month + 1).padStart(2, "0")}`;
  return { dayMonth: l[3] ? `${dm}/${l[3]}` : dm, rest: line.slice(l[0].length) };
}

type Item =
  | { kind: "move"; line: string; date: string; value: number; before: string[]; inline: string; after: string[] }
  | { kind: "orphan"; text: string }
  | { kind: "sep" }
  | { kind: "candidate"; line: string };

const isTableHeader = (norm: string) => /\bDATA\b/.test(norm) && /\b(VALOR|SALDO)\b/.test(norm);
/** Dados da conta ("Nome: …", "Agência: …", "Período: …"): nunca são pedaço de descrição, nem vão para a IA. */
const isAccountInfo = (norm: string) =>
  /^(PERIODO|NOME|CLIENTE|TITULAR|AGENCIA|AG|CONTA|CPF|CNPJ)\s*:/.test(norm) || /\bCONTA[ -](CORRENTE|POUPANCA)\b.*\d{3}/.test(norm);
const isPageMarker = (line: string) => /^\d+\s*\/\s*\d+$/.test(line);
/** Tem texto de verdade além dos valores (≥ 3 letras fora de "R$")? */
const hasWords = (line: string) => (line.replace(AMOUNT_TOKEN, " ").replace(/R\$/g, " ").match(/\p{L}/gu) ?? []).length >= 3;

/**
 * Linhas de PDF → movimentos, candidatas (para a IA) e totais declarados. Genérico, sem regra por banco.
 * Pedaços de descrição sem data nem valor ("órfãos") entre dois movimentos são divididos: a primeira metade
 * completa o movimento de cima e o resto o de baixo (layouts que centralizam o texto em volta da linha da data).
 */
export function parsePdfLines(lines: string[], period: { from: string; to: string }) {
  const statedTotals: { expenseCents?: number; incomeCents?: number } = {};
  let skipped = 0;
  let currentDate: string | null = null;
  const items: Item[] = [];

  for (const raw of lines) {
    const line = sanitizeText(raw);
    if (!line) continue;
    const norm = normalizeText(line);
    const lead = leadingDate(line);
    const rest = lead ? lead.rest.trim() : line;
    const amounts = [...line.matchAll(AMOUNT_TOKEN)];

    if (lead && (rest === "" || isBalanceLine(rest))) {
      currentDate = resolveDayMonth(lead.dayMonth, period.from, period.to) ?? currentDate;
      if (rest !== "") skipped += 1;
      items.push({ kind: "sep" });
      continue;
    }
    if (/^TOTAL\b/.test(norm) && /\b(SAIDAS?|DEBITOS?|ENTRADAS?|CREDITOS?)\b/.test(norm)) {
      const v = amounts[0] ? parseStatementAmount(amounts[0][0]) : null;
      if (v !== null) {
        if (/\b(SAIDAS?|DEBITOS?)\b/.test(norm)) statedTotals.expenseCents = Math.abs(v);
        else statedTotals.incomeCents = Math.abs(v);
      }
      items.push({ kind: "sep" });
      continue;
    }
    if (isBalanceLine(rest)) {
      if (amounts.length) skipped += 1;
      items.push({ kind: "sep" });
      continue;
    }
    if (isPageMarker(line) || (!amounts.length && (isTableHeader(norm) || isAccountInfo(norm)))) {
      items.push({ kind: "sep" });
      continue;
    }
    if (!amounts.length) {
      items.push(lead ? { kind: "sep" } : { kind: "orphan", text: line });
      continue;
    }
    if (!lead && !hasWords(line)) {
      items.push({ kind: "sep" }); // só valores: resumo do topo, nunca vai para a IA
      continue;
    }
    const date = lead ? resolveDayMonth(lead.dayMonth, period.from, period.to) : currentDate;
    const first = amounts[0]!;
    const value = parseStatementAmount(first[0]);
    if (!date || value === null) {
      items.push({ kind: "candidate", line });
      continue;
    }
    const start = lead ? line.length - lead.rest.length : 0;
    items.push({ kind: "move", line, date, value, before: [], inline: line.slice(start, first.index).trim(), after: [] });
  }

  // distribui os órfãos entre os movimentos vizinhos
  for (let i = 0; i < items.length; ) {
    if (items[i]!.kind !== "orphan") { i++; continue; }
    let j = i;
    while (j < items.length && items[j]!.kind === "orphan") j++;
    const texts = items.slice(i, j).map((o) => (o as { text: string }).text);
    const prev = items[i - 1]?.kind === "move" ? (items[i - 1] as Extract<Item, { kind: "move" }>) : null;
    const next = items[j]?.kind === "move" ? (items[j] as Extract<Item, { kind: "move" }>) : null;
    const cut = prev && next ? Math.ceil(texts.length / 2) : prev ? texts.length : 0;
    prev?.after.push(...texts.slice(0, cut));
    next?.before.push(...texts.slice(cut));
    i = j;
  }

  const rows: ParsedRow[] = [];
  const candidates: string[] = [];
  for (const it of items) {
    if (it.kind === "candidate") candidates.push(it.line);
    if (it.kind !== "move") continue;
    const description = [...it.before, it.inline, ...it.after].filter(Boolean).join(" ");
    if (!description) {
      candidates.push(it.line);
      continue;
    }
    rows.push({
      occurredOn: it.date, description: description.slice(0, 500), amountCents: Math.abs(it.value),
      type: it.value < 0 ? "expense" : "income", externalId: null, origin: "pdf",
    });
  }
  return { rows, candidates, skipped, statedTotals };
}
