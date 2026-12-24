import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CategoryDto, TransactionDto } from "@cash/shared";
import { shiftDay, todaySaoPaulo } from "@cash/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sessionMock, sessionValue } from "@/features/auth/test-utils";
import { TransactionSheet } from "./TransactionSheet";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (m: string) => void toastSuccess(m), error: vi.fn() } }));

const cat = (id: string, name: string, type: "income" | "expense", archived = false): CategoryDto => ({
  id, name, type, icon: "Wallet", color: "#3ECF8E", archived, isFallback: false,
});
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const EXPENSES = [cat(ID(1), "Mercado", "expense"), cat(ID(2), "Moradia", "expense")];
const INCOMES = [cat(ID(3), "Salário", "income")];

beforeEach(() => {
  toastSuccess.mockReset();
  sessionMock.request.mockReset();
  sessionMock.request.mockImplementation((path: string, opts?: { method?: string }) => {
    if (path.startsWith("/categories")) return Promise.resolve(path.includes("type=income") ? INCOMES : EXPENSES);
    if (opts?.method === "DELETE") return Promise.resolve(undefined);
    return Promise.resolve({});
  });
  window.matchMedia = ((q: string) => ({
    matches: true, media: q, addEventListener() {}, removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spy = vi.spyOn(client, "invalidateQueries");
  return { spy, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) };
}

const call = (method: string) =>
  sessionMock.request.mock.calls.find(([, o]) => (o as { method?: string } | undefined)?.method === method);

describe("TransactionSheet", () => {
  it("abre com Saída, data de hoje e só chips de saídas não arquivadas", async () => {
    wrap(<TransactionSheet open onOpenChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Saída" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Hoje" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("radio", { name: "Mercado" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Moradia" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Salário" })).not.toBeInTheDocument();
    expect(sessionMock.request).toHaveBeenCalledWith("/categories?type=expense");
  });

  it("trocar para Entrada troca os chips e limpa a categoria", async () => {
    wrap(<TransactionSheet open onOpenChange={() => {}} />);
    await userEvent.click(await screen.findByRole("radio", { name: "Mercado" }));
    expect(screen.getByRole("radio", { name: "Mercado" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Entrada" }));
    expect(await screen.findByRole("radio", { name: "Salário" })).not.toBeChecked();
    expect(screen.queryByRole("radio", { name: "Mercado" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Valor"), "1000");
    await userEvent.click(screen.getByRole("button", { name: /^Salvar entrada de R\$\s10,00$/ }));
    expect(await screen.findByText("Escolha uma categoria")).toBeInTheDocument();
    expect(call("POST")).toBeUndefined();
  });

  it("envia {type, categoryId, amountCents, occurredOn, description}", async () => {
    const onOpenChange = vi.fn();
    const { spy } = wrap(<TransactionSheet open onOpenChange={onOpenChange} />);
    await userEvent.type(screen.getByLabelText("Valor"), "1230");
    await userEvent.click(await screen.findByRole("radio", { name: "Mercado" }));
    await userEvent.type(screen.getByLabelText("Descrição (opcional)"), "  feira ");
    await userEvent.click(screen.getByRole("button", { name: /^Salvar saída de R\$\s12,30$/ }));
    await waitFor(() => expect(call("POST")).toBeDefined());
    expect(call("POST")).toEqual([
      "/transactions",
      {
        method: "POST",
        json: { type: "expense", categoryId: ID(1), amountCents: 1230, occurredOn: todaySaoPaulo(), description: "feira" },
      },
    ]);
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Lançamento salvo"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(spy).toHaveBeenCalledWith({ queryKey: ["transactions"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["reports"] });
  });

  it.each([
    ["Ontem", () => userEvent.click(screen.getByRole("button", { name: "Ontem" })), shiftDay(todaySaoPaulo(), -1)],
    ["outro dia", () => Promise.resolve(fireEvent.change(screen.getByLabelText("Escolher data"), { target: { value: "2026-03-09" } })), "2026-03-09"],
  ])("data: %s vai no envio", async (_, pick, occurredOn) => {
    wrap(<TransactionSheet open onOpenChange={() => {}} />);
    await userEvent.type(screen.getByLabelText("Valor"), "100");
    await userEvent.click(await screen.findByRole("radio", { name: "Mercado" }));
    await pick();
    await userEvent.click(screen.getByRole("button", { name: /^Salvar saída/ }));
    await waitFor(() => expect(call("POST")?.[1]).toMatchObject({ json: { occurredOn } }));
  });

  it("data em mês futuro: o aviso diz quando o lançamento vai aparecer", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T12:00:00Z") });
    try {
      wrap(<TransactionSheet open onOpenChange={() => {}} />);
      await userEvent.type(screen.getByLabelText("Valor"), "100");
      await userEvent.click(await screen.findByRole("radio", { name: "Mercado" }));
      fireEvent.change(screen.getByLabelText("Escolher data"), { target: { value: "2027-01-05" } });
      await userEvent.click(screen.getByRole("button", { name: /^Salvar saída/ }));
      await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Lançamento salvo. Aparece em janeiro de 2027"));
    } finally {
      vi.useRealTimers();
    }
  });

  it("aberto como entrada já pede as categorias de entrada", async () => {
    wrap(<TransactionSheet open onOpenChange={() => {}} defaultType="income" />);
    expect(screen.getByRole("button", { name: "Entrada" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("radio", { name: "Salário" })).toBeInTheDocument();
  });

  it("bloqueia o submit sem valor", async () => {
    wrap(<TransactionSheet open onOpenChange={() => {}} />);
    await userEvent.click(await screen.findByRole("radio", { name: "Mercado" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar saída" }));
    expect(await screen.findByText("Informe um valor válido")).toBeInTheDocument();
    expect(call("POST")).toBeUndefined();
  });

  describe("abaixo de 768px (celular)", () => {
    beforeEach(() => {
      window.matchMedia = ((q: string) => ({
        matches: false, media: q, addEventListener() {}, removeEventListener() {},
      })) as unknown as typeof window.matchMedia;
    });

    it("sobe de baixo, com Salvar fixo no rodapé", async () => {
      wrap(<TransactionSheet open onOpenChange={() => {}} />);
      expect(document.querySelector("[data-slot='panel']")).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Novo lançamento" })).toBeInTheDocument();
      const footer = document.querySelector("[data-slot='sheet-footer']");
      expect(footer).toContainElement(screen.getByRole("button", { name: "Salvar saída" }));
      expect(await screen.findByRole("radio", { name: "Mercado" })).toBeInTheDocument();
    });

    it("botão Fechar fecha a tela", async () => {
      const onOpenChange = vi.fn();
      wrap(<TransactionSheet open onOpenChange={onOpenChange} />);
      await userEvent.click(screen.getByRole("button", { name: "Fechar" }));
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("não foca o valor ao abrir (o teclado não sobe sozinho)", async () => {
      wrap(<TransactionSheet open onOpenChange={() => {}} />);
      await screen.findByRole("radio", { name: "Mercado" });
      expect(screen.getByLabelText("Valor")).not.toHaveFocus();
    });
  });

  it("no computador foca o valor ao abrir", async () => {
    wrap(<TransactionSheet open onOpenChange={() => {}} />);
    await waitFor(() => expect(screen.getByLabelText("Valor")).toHaveFocus());
  });

  it("no novo lançamento dá para ir importar o extrato, e o painel fecha", async () => {
    const onOpenChange = vi.fn();
    wrap(<TransactionSheet open onOpenChange={onOpenChange} />);
    const link = screen.getByRole("link", { name: "Importar extrato" });
    expect(link).toHaveAttribute("href", "/lancamentos/importar");
    expect(document.querySelector("[data-slot='sheet-footer']")).toContainElement(link);
    link.addEventListener("click", (e) => e.preventDefault()); // o jsdom não navega
    await userEvent.click(link);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("na edição não aparece Importar extrato", () => {
    wrap(<TransactionSheet open onOpenChange={() => {}} transaction={tx} />);
    expect(screen.queryByRole("link", { name: "Importar extrato" })).not.toBeInTheDocument();
  });

  it("não mostra Excluir na criação", () => {
    wrap(<TransactionSheet open onOpenChange={() => {}} />);
    expect(screen.queryByRole("button", { name: "Excluir lançamento" })).not.toBeInTheDocument();
  });

  const tx: TransactionDto = {
    id: ID(9), type: "expense", amountCents: 5000, occurredOn: "2026-10-01", description: "antigo",
    category: { id: ID(7), name: "Velha", icon: "Wallet", color: "#3ECF8E" },
  };

  it("edição: mostra Excluir, inclui categoria arquivada e salva com PATCH", async () => {
    const onOpenChange = vi.fn();
    wrap(<TransactionSheet open onOpenChange={onOpenChange} transaction={tx} />);
    expect(screen.getByLabelText("Valor")).toHaveValue("50,00");
    expect(await screen.findByRole("radio", { name: "Velha" })).toBeChecked();
    expect(screen.getByLabelText("Escolher data")).toHaveValue("2026-10-01");
    await userEvent.click(screen.getByRole("button", { name: /^Salvar saída de/ }));
    await waitFor(() => expect(call("PATCH")).toBeDefined());
    expect(call("PATCH")).toEqual([
      `/transactions/${ID(9)}`,
      {
        method: "PATCH",
        json: { type: "expense", categoryId: ID(7), amountCents: 5000, occurredOn: "2026-10-01", description: "antigo" },
      },
    ]);
  });

  it("edição: excluir pede confirmação", async () => {
    const onOpenChange = vi.fn();
    wrap(<TransactionSheet open onOpenChange={onOpenChange} transaction={tx} />);
    await userEvent.click(screen.getByRole("button", { name: "Excluir lançamento" }));
    expect(call("DELETE")).toBeUndefined();
    const confirm = screen.getByText("Excluir este lançamento?").parentElement as HTMLElement;
    await userEvent.click(within(confirm).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(call("DELETE")).toEqual([`/transactions/${ID(9)}`, { method: "DELETE" }]));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Lançamento excluído"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
