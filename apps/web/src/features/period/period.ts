import { isMonthKey, monthLabel, shiftMonth } from "@cash/shared";

/** Período de uma tela. Com `year`, vale o ano inteiro ("Ano todo") e `month` é o mês a que se volta. */
export interface Period {
  month: string;
  year?: number;
}

export interface StripWindow {
  /** Último mês da fita. */
  until: string;
  /** Os 12 meses, do mais antigo ao mais novo. */
  months: string[];
  prev: Period | null;
  next: Period | null;
}

type Params = Pick<URLSearchParams, "get">;

const FIRST_YEAR = 2000;
const FIRST_MONTH = `${FIRST_YEAR}-01`;
const YEAR_PATHS = ["/gastos", "/entradas"];

const yearOf = (month: string) => Number(month.slice(0, 4));
const monthIndex = (month: string) => yearOf(month) * 12 + Number(month.slice(5)) - 1;

/** O mês a mostrar dentro de um ano: dezembro, ou o mês atual se o ano ainda está correndo. */
const lastMonthOf = (year: number, current: string) => (year === yearOf(current) ? current : `${year}-12`);

/** Lê `?mes=` e `?ano=`. Valor ausente, inválido, futuro ou anterior a 2000 cai no mês atual. */
export function parsePeriod(params: Params, current: string): Period {
  const mes = params.get("mes") ?? "";
  const month = isMonthKey(mes) && mes >= FIRST_MONTH && mes <= current ? mes : null;

  const ano = params.get("ano") ?? "";
  const year = /^\d{4}$/.test(ano) ? Number(ano) : 0;
  if (year < FIRST_YEAR || year > yearOf(current)) return { month: month ?? current };
  return { month: month && yearOf(month) === year ? month : lastMonthOf(year, current), year };
}

export function periodParams(p: Period): Record<"mes" | "ano", string | undefined> {
  return { mes: p.month, ano: p.year === undefined ? undefined : String(p.year) };
}

const monthsUntil = (until: string) => Array.from({ length: 12 }, (_, i) => shiftMonth(until, i - 11));

/**
 * Os 12 meses da fita. Por mês, a fita anda em blocos de 12 contados para trás a partir do mês atual.
 * Em "Ano todo" de um ano encerrado, mostra janeiro a dezembro dele, e as setas trocam o ano.
 */
export function stripWindow(p: Period, current: string): StripWindow {
  if (p.year !== undefined) {
    const { year } = p;
    const inYear = (y: number): Period => ({ month: lastMonthOf(y, current), year: y });
    const until = lastMonthOf(year, current);
    return {
      until,
      months: monthsUntil(until),
      prev: year > FIRST_YEAR ? inYear(year - 1) : null,
      next: year < yearOf(current) ? inYear(year + 1) : null,
    };
  }
  const blocksBack = Math.floor((monthIndex(current) - monthIndex(p.month)) / 12);
  const until = shiftMonth(current, -12 * blocksBack);
  return {
    until,
    months: monthsUntil(until),
    prev: shiftMonth(until, -23) >= FIRST_MONTH ? { month: shiftMonth(until, -12) } : null,
    next: blocksBack > 0 ? { month: shiftMonth(until, 12) } : null,
  };
}

export function isInPeriod(month: string, p: Period): boolean {
  return p.year === undefined ? month === p.month : yearOf(month) === p.year;
}

/** "2026-12" → "dezembro" */
export function monthName(month: string): string {
  return monthLabel(month).split(" de ")[0]!;
}

const short = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });

/** "2026-10" → "out" (o Intl pode devolver "out." com ponto). */
export function shortMonth(month: string): string {
  return short.format(new Date(`${month}-01T00:00:00Z`)).replace(/\.$/, "");
}

/** "dezembro", ou "dezembro de 2026" quando o ano não é o corrente; em "Ano todo", "2026". */
export function periodName(p: Period, current: string): string {
  if (p.year !== undefined) return String(p.year);
  return yearOf(p.month) === yearOf(current) ? monthName(p.month) : monthLabel(p.month);
}

/** Link de navegação que mantém o mês escolhido. O ano inteiro só existe em Gastos e Entradas. */
export function navHref(path: string, params: Params): string {
  const next = new URLSearchParams();
  const mes = params.get("mes") ?? "";
  const ano = params.get("ano") ?? "";
  if (isMonthKey(mes)) next.set("mes", mes);
  if (YEAR_PATHS.includes(path) && /^\d{4}$/.test(ano)) next.set("ano", ano);
  const qs = next.toString();
  return qs ? `${path}?${qs}` : path;
}
