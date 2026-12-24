import { shiftMonth, type ByCategoryReport, type MonthlyReport, type TransactionDto } from "@cash/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetMocks, sessionMock, sessionValue } from "@/features/auth/test-utils";
import { CategoryReportView } from "./CategoryReportView";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
let pathname = "/gastos";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace }),
  usePathname: () => pathname,
  useSearchParams: () => nav.params,
}));
const open = vi.fn();
vi.mock("@/features/transactions/TransactionSheetProvider", () => ({ useTransactionSheet: () => ({ open }) }));

type Item = ByCategoryReport["items"][number];
const item = (categoryId: string, name: string, totalCents: number, share: number, over: Partial<Item> = {}): Item => ({
  categoryId, name, icon: "ShoppingCart", color: "#3ECF8E", archived: false, totalCents, share, count: 1, ...over,
});
const report = (items: Item[]): ByCategoryReport => ({ period: {}, totalCents: items.reduce((s, i) => s + i.totalCents, 0), items });
const OCTOBER = report([
  item("m", "Mercado", 62500, 0.625, { count: 3 }), item("t", "Transporte", 25000, 0.25), item("l", "Lazer", 12500, 0.125, { archived: true }),
]);
const SEPTEMBER = report([item("m", "Mercado", 50500, 0.6), item("t", "Transporte", 25000, 0.3), item("x", "Saúde", 12500, 0.1)]);
const tx = (id: string): TransactionDto => ({
  id, type: "expense", amountCents: 1000, occurredOn: "2026-10-09", description: `Compra ${id}`,
  category: { id: "m", name: "Mercado", icon: "ShoppingCart", color: "#3ECF8E" },
});

type Reply = (path: string) => unknown;
let replies: Record<string, Reply>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-20T12:00:00Z") });
  resetMocks();
  open.mockReset();
  pathname = "/gastos";
  nav.params = new URLSearchParams("mes=2026-10");
  replies = {
    "/reports/monthly": (): MonthlyReport => ({
      items: Array.from({ length: 12 }, (_, i) => ({ month: shiftMonth("2026-10", i - 11), incomeCents: 7, expenseCents: 7, balanceCents: 0 })),
    }),
    "/reports/by-category": (p) => (p.includes("month=2026-09") ? SEPTEMBER : OCTOBER),
    "/transactions": () => ({ items: [tx("1"), tx("2")], nextCursor: null }),
  };
  sessionMock.request.mockImplementation((path: string) => {
    const reply = replies[path.split("?")[0]!]!(path);
    return reply instanceof Promise ? reply : Promise.resolve(reply);
  });
});
afterEach(() => vi.useRealTimers());

function renderView(type: "expense" | "income" = "expense") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = () => <QueryClientProvider client={client}><CategoryReportView type={type} /></QueryClientProvider>;
  const r = render(ui());
  return { ...r, client, goTo: (qs: string) => { nav.params = new URLSearchParams(qs); r.rerender(ui()); } };
}
const list = () => screen.findByRole("list", { name: /por categoria/ });
const total = (text: RegExp) => waitFor(() => expect(screen.getByTestId("total").textContent).toMatch(text));
const segments = () => [...document.querySelectorAll<HTMLElement>("[data-segment]")].map((s) => [s.dataset.segment, s.style.opacity]);
const requested = (path: string) => expect(sessionMock.request).toHaveBeenCalledWith(path);

describe("CategoryReportView", () => {
  it("mostra o total do mês, a comparação e as categorias na ordem recebida", async () => {
    renderView();
    expect(screen.getByRole("heading", { level: 1, name: "Gastos de outubro" })).toBeInTheDocument();
    await total(/^R\$\s1\.000,00$/);
    expect(await screen.findByText(/^R\$\s120,00 a mais que em setembro\.$/)).toBeInTheDocument();
    const rows = within(await list()).getAllByRole("button");
    expect(rows.map((r) => r.textContent.replace(/\s/g, " "))).toEqual([
      "MercadoR$ 120,00 a mais que em setembro63%R$ 625,00",
      "TransporteIgual a setembro25%R$ 250,00",
      "Lazer (arquivada)R$ 125,00 a mais que em setembro13%R$ 125,00",
    ]);
    requested("/reports/by-category?type=expense&month=2026-10");
    requested("/reports/by-category?type=expense&month=2026-09");
  });

  it("mês anterior sem nada: nenhuma comparação", async () => {
    replies["/reports/by-category"] = (p) => (p.includes("month=2026-09") ? report([]) : OCTOBER);
    renderView();
    await list();
    await waitFor(() => requested("/reports/by-category?type=expense&month=2026-09"));
    expect(screen.queryByText(/a mais|a menos|Igual a/)).not.toBeInTheDocument();
  });

  it("a fita mostra só o tipo da tela e troca o mês", async () => {
    renderView();
    await userEvent.click(await screen.findByRole("button", { name: /^setembro de 2026: saiu R\$\s0,07$/ }));
    expect(nav.replace).toHaveBeenCalledWith("/gastos?mes=2026-09", { scroll: false });
  });

  it("alterna entre Gastos e Entradas mantendo o período", async () => {
    nav.params = new URLSearchParams("mes=2026-10&ano=2026&categoria=m");
    renderView();
    expect(screen.getByRole("link", { name: "Gastos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Entradas" })).toHaveAttribute("href", "/entradas?mes=2026-10&ano=2026");
    await list();
  });

  it("Ano todo: liga pela URL e volta para o mês", async () => {
    const { goTo } = renderView();
    await userEvent.click(screen.getByRole("button", { name: "Ano todo" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/gastos?mes=2026-10&ano=2026", { scroll: false });
    goTo("mes=2026-10&ano=2026");
    expect(screen.getByRole("heading", { level: 1, name: "Gastos de 2026" })).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Ano todo" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    requested("/reports/by-category?type=expense&year=2026");
    await userEvent.click(toggle);
    expect(nav.replace).toHaveBeenLastCalledWith("/gastos?mes=2026-10", { scroll: false });
  });

  it("Ano todo: total vem das categorias e cada linha diz quantos lançamentos tem", async () => {
    nav.params = new URLSearchParams("mes=2026-10&ano=2026");
    renderView();
    await total(/^R\$\s1\.000,00$/);
    expect(await screen.findByText("3 lançamentos")).toBeInTheDocument();
    expect(screen.getAllByText("1 lançamento")).toHaveLength(2);
    expect(screen.getByText("Soma do ano até agora.")).toBeInTheDocument();
    expect(screen.queryByText(/a mais|a menos/)).not.toBeInTheDocument();
  });

  it("API ainda sem a contagem: a linha fica sem detalhe, sem 'undefined'", async () => {
    nav.params = new URLSearchParams("ano=2026");
    replies["/reports/by-category"] = () => report([item("m", "Mercado", 100, 1, { count: undefined })]);
    renderView();
    expect(within(await list()).getByRole("button").textContent.replace(/\s/g, " ")).toBe("Mercado100%R$ 1,00");
  });

  it("tocar em uma categoria a abre na URL; aberta, mostra os lançamentos e apaga as outras cores", async () => {
    const { goTo } = renderView();
    await userEvent.click(within(await list()).getByRole("button", { name: /^Mercado/ }));
    expect(nav.replace).toHaveBeenLastCalledWith("/gastos?mes=2026-10&categoria=m", { scroll: false });
    goTo("mes=2026-10&categoria=m");
    const row = within(await list()).getByRole("button", { name: /^Mercado/ });
    expect(row).toHaveAttribute("aria-expanded", "true");
    requested("/transactions?month=2026-10&categoryId=m&limit=30");
    expect(segments()).toEqual([["m", "1"], ["t", "0.25"], ["l", "0.25"]]);
    await userEvent.click(await screen.findByRole("button", { name: /09 out.*Compra 2/ }));
    expect(open).toHaveBeenCalledWith(tx("2"));
    await userEvent.click(row);
    expect(nav.replace).toHaveBeenLastCalledWith("/gastos?mes=2026-10", { scroll: false });
  });

  it("categoria aberta no Ano todo busca o ano; com mais páginas, Carregar mais", async () => {
    nav.params = new URLSearchParams("mes=2026-10&ano=2026&categoria=m");
    replies["/transactions"] = (p) => (p.includes("cursor=C2") ? { items: [tx("3")], nextCursor: null } : { items: [tx("1")], nextCursor: "C2" });
    renderView();
    await userEvent.click(await screen.findByRole("button", { name: "Carregar mais" }));
    expect(await screen.findByRole("button", { name: /Compra 3/ })).toBeInTheDocument();
    requested("/transactions?year=2026&categoryId=m&limit=30");
    expect(screen.queryByRole("button", { name: "Carregar mais" })).not.toBeInTheDocument();
  });

  it("erro ao abrir a categoria mostra Tentar de novo ali mesmo", async () => {
    nav.params = new URLSearchParams("mes=2026-10&categoria=m");
    replies["/transactions"] = () => Promise.reject(new Error("x"));
    renderView();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar os lançamentos.");
    expect(await list()).toBeInTheDocument();
  });

  it("excluir o último lançamento da categoria aberta: ela some e a faixa volta às cores normais", async () => {
    nav.params = new URLSearchParams("mes=2026-10&categoria=m");
    const { client } = renderView();
    await screen.findByRole("button", { name: /Compra 1/ });
    const rest = report([item("t", "Transporte", 25000, 0.67), item("l", "Lazer", 12500, 0.33)]);
    replies["/reports/by-category"] = () => rest;
    await client.invalidateQueries({ queryKey: ["reports"] });
    await waitFor(() => expect(segments()).toEqual([["t", "1"], ["l", "1"]]));
    expect(within(await list()).getAllByRole("button").every((b) => b.getAttribute("aria-expanded") === "false")).toBe(true);
  });

  it("enquanto o novo mês não chega: total — e lista apagada, nunca o valor antigo com o nome novo", async () => {
    const { goTo } = renderView();
    await total(/^R\$\s1\.000,00$/);
    replies["/reports/by-category"] = () => new Promise(() => {});
    goTo("mes=2026-08");
    expect(screen.getByRole("heading", { level: 1, name: "Gastos de agosto" })).toBeInTheDocument();
    expect(screen.getByTestId("total")).toHaveTextContent("—");
    expect((await list()).closest("[aria-busy]")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/a mais|a menos/)).not.toBeInTheDocument();
  });

  it("vazio convida a registrar", async () => {
    replies["/reports/by-category"] = () => report([]);
    renderView();
    expect(await screen.findByText("Nenhum gasto em outubro.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Registrar lançamento" }));
    expect(open).toHaveBeenCalledWith();
  });

  it("Entradas tem os próprios textos", async () => {
    pathname = "/entradas";
    nav.params = new URLSearchParams("ano=2025");
    replies["/reports/by-category"] = () => report([]);
    renderView("income");
    expect(screen.getByRole("heading", { level: 1, name: "Entradas de 2025" })).toBeInTheDocument();
    expect(await screen.findByText("Nenhuma entrada em 2025.")).toBeInTheDocument();
    requested("/reports/by-category?type=income&year=2025");
    requested("/reports/monthly?months=12&until=2025-12");
  });

  it("erro no relatório pode ser refeito", async () => {
    replies["/reports/by-category"] = () => Promise.reject(new Error("x"));
    renderView();
    const retry = await screen.findByRole("button", { name: "Tentar de novo" });
    replies["/reports/by-category"] = () => OCTOBER;
    await userEvent.click(retry);
    expect(await list()).toBeInTheDocument();
  });
});
