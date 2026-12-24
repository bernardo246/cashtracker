import { shiftMonth, type ByCategoryReport, type CategoryDto, type MonthlyReport } from "@cash/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetMocks, sessionMock, sessionValue } from "@/features/auth/test-utils";
import { TransactionsView } from "./TransactionsView";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace }),
  usePathname: () => "/lancamentos",
  useSearchParams: () => nav.params,
}));
vi.mock("./TransactionSheetProvider", () => ({ useTransactionSheet: () => ({ open: vi.fn() }) }));

const monthly: MonthlyReport = {
  items: Array.from({ length: 12 }, (_, i) => ({ month: shiftMonth("2026-10", i - 11), incomeCents: 10000, expenseCents: 4000, balanceCents: 6000 })),
};
const report = (names: string[]): ByCategoryReport => ({
  period: { month: "2026-10" }, totalCents: 100,
  items: names.map((name) => ({ categoryId: name.toLowerCase(), name, icon: "Wallet", color: "#3ECF8E", archived: false, totalCents: 50, share: 0.5 })),
});
const all: CategoryDto[] = [{ id: "viagem", name: "Viagem", type: "expense", icon: "Plane", color: "#60A5FA", archived: true, isFallback: false }];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-20T12:00:00Z") });
  resetMocks();
  nav.params = new URLSearchParams("mes=2026-10");
  sessionMock.request.mockImplementation((path: string) => {
    if (path.startsWith("/reports/monthly")) return Promise.resolve(monthly);
    if (path.startsWith("/reports/by-category")) return Promise.resolve(report(path.includes("type=income") ? ["Salário"] : ["Mercado", "Lazer"]));
    if (path.startsWith("/categories")) return Promise.resolve(all);
    return Promise.resolve({ items: [], nextCursor: null });
  });
});
afterEach(() => vi.useRealTimers());

function renderView() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><TransactionsView /></QueryClientProvider>);
}
const chips = () => within(screen.getByRole("group", { name: "Categoria" }));

describe("TransactionsView", () => {
  it("mostra o mês, os totais, a fita e o acesso à importação", async () => {
    renderView();
    expect(screen.getByRole("heading", { level: 1, name: "Lançamentos de outubro" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("income").textContent).toMatch(/^R\$\s100,00$/));
    expect(screen.getByTestId("expense").textContent).toMatch(/^R\$\s40,00$/);
    expect(screen.getByRole("group", { name: "Escolher mês" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Importar extrato" })).toHaveAttribute("href", "/lancamentos/importar");
  });

  it("tem um botão por categoria do mês: saídas e depois entradas", async () => {
    renderView();
    await screen.findByRole("button", { name: "Salário" });
    await waitFor(() => expect(chips().getAllByRole("button").map((b) => b.textContent)).toEqual(["Mercado", "Lazer", "Salário"]));
    await userEvent.click(chips().getByRole("button", { name: "Lazer" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/lancamentos?mes=2026-10&categoria=lazer", { scroll: false });
  });

  it("com o tipo escolhido só mostra as categorias dele, e tocar na ativa tira o filtro", async () => {
    nav.params = new URLSearchParams("mes=2026-10&tipo=saida&categoria=lazer");
    renderView();
    const lazer = await screen.findByRole("button", { name: "Lazer" });
    expect(lazer).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Salário" })).not.toBeInTheDocument();
    expect(sessionMock.request).not.toHaveBeenCalledWith(expect.stringContaining("type=income"));
    await userEvent.click(lazer);
    expect(nav.replace).toHaveBeenLastCalledWith("/lancamentos?mes=2026-10&tipo=saida", { scroll: false });
  });

  it("trocar o tipo limpa a categoria", async () => {
    nav.params = new URLSearchParams("mes=2026-10&categoria=lazer");
    renderView();
    await userEvent.click(screen.getByRole("button", { name: "Entradas" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/lancamentos?mes=2026-10&tipo=entrada", { scroll: false });
  });

  it("categoria filtrada sem lançamento no mês continua visível; limpar tira os dois filtros", async () => {
    nav.params = new URLSearchParams("mes=2026-10&tipo=saida&categoria=viagem");
    renderView();
    expect(await screen.findByRole("button", { name: "Viagem" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(await screen.findByRole("button", { name: "Limpar filtros" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/lancamentos?mes=2026-10", { scroll: false });
  });

  it("trocar de mês mantém os filtros", async () => {
    nav.params = new URLSearchParams("mes=2026-10&tipo=saida");
    renderView();
    await userEvent.click(screen.getByRole("button", { name: /^setembro de 2026/ }));
    expect(nav.replace).toHaveBeenLastCalledWith("/lancamentos?mes=2026-09&tipo=saida", { scroll: false });
  });
});
