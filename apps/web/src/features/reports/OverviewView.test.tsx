import type { ByCategoryReport, MonthlyReport, TransactionDto, TransactionPage } from "@cash/shared";
import { shiftMonth } from "@cash/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetMocks, sessionMock, sessionValue } from "@/features/auth/test-utils";
import { OverviewView } from "./OverviewView";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace }),
  usePathname: () => "/visao-geral",
  useSearchParams: () => nav.params,
}));
const open = vi.fn();
vi.mock("@/features/transactions/TransactionSheetProvider", () => ({ useTransactionSheet: () => ({ open }) }));

type Totals = Record<string, [income: number, expense: number]>;
const monthly = (until: string, totals: Totals = {}): MonthlyReport => ({
  items: Array.from({ length: 12 }, (_, i) => {
    const month = shiftMonth(until, i - 11);
    const [incomeCents, expenseCents] = totals[month] ?? [0, 0];
    return { month, incomeCents, expenseCents, balanceCents: incomeCents - expenseCents };
  }),
});
const category = (n: number): ByCategoryReport["items"][number] => ({
  categoryId: `c${n}`, name: `Cat ${n}`, icon: "Wallet", color: "#3ECF8E", archived: false, totalCents: 10000 - n * 1000, share: n === 7 ? 0.002 : 0.2, count: 1,
});
const byCategory = (n: number): ByCategoryReport => ({
  period: { month: "2026-10" }, totalCents: n ? 15000 : 0, items: Array.from({ length: n }, (_, i) => category(i + 1)),
});
const tx = (id: string): TransactionDto => ({
  id, type: "expense", amountCents: 1000, occurredOn: "2026-10-19", description: `Compra ${id}`,
  category: { id: "c", name: "Mercado", icon: "Wallet", color: "#3ECF8E" },
});

interface Answers { totals?: Totals; categories?: number; txs?: TransactionDto[] }
function respond({ totals = { "2026-10": [10000, 15000], "2026-09": [500, 100] }, categories = 2, txs = [tx("1")] }: Answers = {}) {
  sessionMock.request.mockImplementation((path: string) => {
    const until = new URLSearchParams(path.split("?")[1]).get("until") ?? "2026-10";
    if (path.startsWith("/reports/monthly")) return Promise.resolve(monthly(until, totals));
    if (path.startsWith("/reports/by-category")) return Promise.resolve(byCategory(categories));
    return Promise.resolve({ items: txs, nextCursor: null } satisfies TransactionPage);
  });
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
function renderView() {
  const qc = client();
  const ui = () => <QueryClientProvider client={qc}><OverviewView /></QueryClientProvider>;
  const r = render(ui());
  return { ...r, goTo: (qs: string) => { nav.params = new URLSearchParams(qs); r.rerender(ui()); } };
}
const balance = (text: RegExp | string) => waitFor(() => expect(screen.getByTestId("balance").textContent).toMatch(text));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-20T12:00:00Z") });
  resetMocks();
  open.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("OverviewView", () => {
  it("mostra o saldo do mês, quanto entrou e saiu e a proporção", async () => {
    respond();
    renderView();
    await balance(/^−R\$\s50,00$/);
    expect(screen.getByRole("heading", { level: 1, name: "Saldo de outubro" })).toBeInTheDocument();
    expect(screen.getByTestId("balance")).toHaveClass("text-danger");
    expect(screen.getByTestId("income").textContent).toMatch(/^R\$\s100,00$/);
    expect(screen.getByTestId("expense").textContent).toMatch(/^R\$\s150,00$/);
    expect(screen.getByText("De cada R$ 100 que entraram, R$ 150 saíram.")).toBeInTheDocument();
    expect(sessionMock.request).toHaveBeenCalledWith("/reports/monthly?months=12");
    expect(sessionMock.request).toHaveBeenCalledWith("/reports/by-category?type=expense&month=2026-10");
    expect(sessionMock.request).toHaveBeenCalledWith("/transactions?month=2026-10&limit=6");
  });

  it("sem entradas no mês diz isso, em vez de dividir por zero", async () => {
    respond({ totals: { "2026-10": [0, 15000] } });
    renderView();
    expect(await screen.findByText("Nada entrou neste mês.")).toBeInTheDocument();
  });

  it("'Para onde foi' mostra até 6 categorias, com link que já abre a categoria em Gastos", async () => {
    nav.params = new URLSearchParams("mes=2026-10");
    respond({ categories: 8 });
    renderView();
    const list = await screen.findByRole("list", { name: "Para onde foi" });
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(6);
    expect(links[0]).toHaveAttribute("href", "/gastos?mes=2026-10&categoria=c1");
    expect(links[0]!.textContent).toMatch(/Cat 1.*20%.*R\$\s90,00/);
    expect(screen.getByRole("link", { name: "Ver gastos" })).toHaveAttribute("href", "/gastos?mes=2026-10");
  });

  it("'Últimos lançamentos' são os do mês; tocar abre a edição e 'Ver todos' mantém o mês", async () => {
    nav.params = new URLSearchParams("mes=2026-10");
    respond({ txs: ["1", "2", "3"].map(tx) });
    renderView();
    const list = await screen.findByRole("list", { name: "Últimos lançamentos" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(within(list).getAllByText("Ontem")).toHaveLength(3);
    await userEvent.click(within(list).getByRole("button", { name: /Compra 2/ }));
    expect(open).toHaveBeenCalledWith(tx("2"));
    expect(screen.getByRole("link", { name: "Ver todos" })).toHaveAttribute("href", "/lancamentos?mes=2026-10");
  });

  it("tocar em um mês da fita troca o período na URL", async () => {
    respond();
    renderView();
    await userEvent.click(await screen.findByRole("button", { name: /^setembro de 2026: entrou/ }));
    expect(nav.replace).toHaveBeenCalledWith("/visao-geral?mes=2026-09", { scroll: false });
  });

  it("outro mês da mesma fita usa os dados que já chegaram", async () => {
    respond();
    const { goTo } = renderView();
    await balance(/50,00$/);
    goTo("mes=2026-09");
    expect(screen.getByRole("heading", { level: 1, name: "Saldo de setembro" })).toBeInTheDocument();
    await balance(/^\+R\$\s4,00$/);
    expect(sessionMock.request.mock.calls.filter(([p]) => String(p).startsWith("/reports/monthly"))).toHaveLength(1);
  });

  it("ao voltar 12 meses, enquanto a resposta não chega, mostra — e nunca o valor do outro mês", async () => {
    respond();
    const { goTo } = renderView();
    await balance(/50,00$/);
    sessionMock.request.mockImplementation(() => new Promise(() => {}));
    goTo("mes=2025-10");
    expect(screen.getByRole("heading", { level: 1, name: "Saldo de outubro de 2025" })).toBeInTheDocument();
    expect(screen.getByTestId("balance")).toHaveTextContent("—");
    expect(screen.getByTestId("income")).toHaveTextContent("—");
    expect(sessionMock.request).toHaveBeenCalledWith("/reports/monthly?months=12&until=2025-10");
    // as listas do mês anterior ficam apagadas até a troca
    expect(screen.getByRole("list", { name: "Para onde foi" }).closest("[aria-busy]")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("list", { name: "Últimos lançamentos" }).closest("[aria-busy]")).toHaveAttribute("aria-busy", "true");
  });

  it("conta vazia: fita com 12 meses, R$ 0,00 e convite para registrar", async () => {
    respond({ totals: {}, categories: 0, txs: [] });
    renderView();
    await balance(/^R\$\s0,00$/);
    expect(within(screen.getByRole("group", { name: "Escolher mês" })).getAllByRole("button")).toHaveLength(12);
    expect(await screen.findByText("Nenhum gasto em outubro.")).toBeInTheDocument();
    expect(await screen.findByText("Nenhum lançamento em outubro.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Registrar lançamento" }));
    expect(open).toHaveBeenCalledWith();
  });

  it("erro em uma parte não derruba as outras e pode ser refeito", async () => {
    respond();
    const ok = sessionMock.request.getMockImplementation() as (p: string) => Promise<unknown>;
    sessionMock.request.mockImplementation((p: string) => (p.startsWith("/reports/monthly") ? Promise.reject(new Error("x")) : ok(p)));
    renderView();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Não foi possível carregar os totais.");
    expect(await screen.findByRole("list", { name: "Últimos lançamentos" })).toBeInTheDocument();
    expect(screen.getByTestId("balance")).toHaveTextContent("—");
    respond();
    await userEvent.click(within(alert).getByRole("button", { name: "Tentar de novo" }));
    await balance(/50,00$/);
  });
});
