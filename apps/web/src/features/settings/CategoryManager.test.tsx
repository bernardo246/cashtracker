import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CategoryDto } from "@cash/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sessionMock, sessionValue } from "@/features/auth/test-utils";
import { ApiError } from "@/lib/api-client";
import { CategoryManager } from "./CategoryManager";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const cat = (id: string, name: string, type: "income" | "expense", archived = false, isFallback = false): CategoryDto => ({
  id, name, type, icon: "Wallet", color: "#3ECF8E", archived, isFallback,
});
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const EXPENSES = [cat(ID(1), "Mercado", "expense"), cat(ID(2), "Antiga", "expense", true), cat(ID(4), "Outros", "expense", false, true)];
const INCOMES = [cat(ID(3), "Salário", "income")];

beforeEach(() => {
  sessionMock.request.mockReset();
  sessionMock.request.mockImplementation((path: string) => {
    if (path.startsWith("/categories?")) return Promise.resolve(path.includes("type=income") ? INCOMES : EXPENSES);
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

const tile = (name: string | RegExp) => screen.findByRole("button", { name });
const openEditor = () => screen.queryByRole("region", { name: /^(Editar|Nova categoria)/ });
const editor = (name: string) => within(screen.getByRole("region", { name }));

describe("CategoryManager", () => {
  it("mostra as categorias em blocos (inclusive arquivadas) e troca para entradas", async () => {
    wrap(<CategoryManager />);
    expect(await tile("Mercado")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Antiga (arquivada)" })).toBeInTheDocument();
    expect(sessionMock.request).toHaveBeenCalledWith("/categories?type=expense&includeArchived=true");
    await userEvent.click(screen.getByRole("button", { name: "Entradas" }));
    expect(await tile("Salário")).toBeInTheDocument();
  });

  it("tocar no bloco abre a edição; tocar de novo, ou trocar o tipo, fecha", async () => {
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Mercado"));
    expect(screen.getByRole("button", { name: "Mercado" })).toHaveAttribute("aria-pressed", "true");
    expect(editor("Editar Mercado").getByLabelText("Nome da categoria")).toHaveValue("Mercado");
    await userEvent.click(screen.getByRole("button", { name: "Outros" }));
    expect(editor("Editar Outros").getByLabelText("Nome da categoria")).toHaveValue("Outros");
    await userEvent.click(screen.getByRole("button", { name: "Outros" }));
    expect(openEditor()).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mercado" }));
    await userEvent.click(screen.getByRole("button", { name: "Entradas" }));
    expect(openEditor()).not.toBeInTheDocument();
  });

  it("edita nome, ícone e cor", async () => {
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Mercado"));
    const e = editor("Editar Mercado");
    expect(e.getByRole("button", { name: "Verde" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.clear(e.getByLabelText("Nome da categoria"));
    await userEvent.type(e.getByLabelText("Nome da categoria"), "Feira");
    await userEvent.click(e.getByRole("button", { name: "Laranja" }));
    await userEvent.click(e.getByRole("button", { name: "Salvar categoria" }));
    await waitFor(() =>
      expect(call("PATCH")).toEqual([`/categories/${ID(1)}`, { method: "PATCH", json: { name: "Feira", icon: "Wallet", color: "#FB923C" } }]),
    );
    await waitFor(() => expect(openEditor()).not.toBeInTheDocument());
  });

  it("cria categoria com nome, ícone e cor", async () => {
    const { spy } = wrap(<CategoryManager />);
    await userEvent.click(await tile("Nova categoria"));
    const e = editor("Nova categoria");
    await userEvent.type(e.getByLabelText("Nome da categoria"), "Pets");
    await userEvent.click(e.getByRole("button", { name: "Dog" }));
    await userEvent.click(e.getByRole("button", { name: "Azul" }));
    expect(e.queryByRole("button", { name: /Arquivar|Excluir/ })).not.toBeInTheDocument();
    await userEvent.click(e.getByRole("button", { name: "Salvar categoria" }));
    await waitFor(() => expect(call("POST")).toBeDefined());
    expect(call("POST")).toEqual([
      "/categories",
      { method: "POST", json: { name: "Pets", type: "expense", icon: "Dog", color: "#60A5FA" } },
    ]);
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ["categories"] }));
    expect(spy).toHaveBeenCalledWith({ queryKey: ["reports"] });
  });

  it("nome vazio não envia", async () => {
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Nova categoria"));
    await userEvent.click(editor("Nova categoria").getByRole("button", { name: "Salvar categoria" }));
    expect(await screen.findByText("Informe o nome (até 40 caracteres)")).toBeInTheDocument();
    expect(call("POST")).toBeUndefined();
  });

  it("nome repetido (409) mostra o erro e mantém a edição aberta", async () => {
    sessionMock.request.mockImplementation((path: string, opts?: { method?: string }) => {
      if (opts?.method === "POST") return Promise.reject(new ApiError(409, "CATEGORY_EXISTS", "Já existe uma categoria com esse nome."));
      return Promise.resolve(EXPENSES);
    });
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Nova categoria"));
    await userEvent.type(screen.getByLabelText("Nome da categoria"), "Mercado");
    await userEvent.click(screen.getByRole("button", { name: "Salvar categoria" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Já existe uma categoria com esse nome.");
    expect(screen.getByLabelText("Nome da categoria")).toHaveValue("Mercado");
  });

  it("arquiva e desarquiva", async () => {
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Mercado"));
    await userEvent.click(screen.getByRole("button", { name: "Arquivar" }));
    await waitFor(() => expect(call("PATCH")).toEqual([`/categories/${ID(1)}`, { method: "PATCH", json: { archived: true } }]));
    await waitFor(() => expect(openEditor()).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Antiga (arquivada)" }));
    await userEvent.click(screen.getByRole("button", { name: "Desarquivar" }));
    await waitFor(() =>
      expect(sessionMock.request).toHaveBeenCalledWith(`/categories/${ID(2)}`, { method: "PATCH", json: { archived: false } }),
    );
  });

  it("exclui só depois de confirmar", async () => {
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Mercado"));
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(call("DELETE")).toBeUndefined();
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(call("DELETE")?.[0]).toBe(`/categories/${ID(1)}`));
    await waitFor(() => expect(openEditor()).not.toBeInTheDocument());
  });

  it("409 CATEGORY_IN_USE mostra a mensagem e o botão Arquivar", async () => {
    sessionMock.request.mockImplementation((path: string, opts?: { method?: string }) => {
      if (opts?.method === "DELETE")
        return Promise.reject(new ApiError(409, "CATEGORY_IN_USE", "Esta categoria tem lançamentos. Arquive-a em vez de excluir."));
      return Promise.resolve(EXPENSES);
    });
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Mercado"));
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Excluir" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("Esta categoria tem lançamentos. Arquive-a em vez de excluir.");
    await userEvent.click(dialog.getByRole("button", { name: "Arquivar" }));
    await waitFor(() =>
      expect(sessionMock.request).toHaveBeenCalledWith(`/categories/${ID(1)}`, { method: "PATCH", json: { archived: true } }),
    );
  });

  it("'Outros' não pode ser arquivada nem excluída, e explica para que serve", async () => {
    wrap(<CategoryManager />);
    await userEvent.click(await tile("Outros"));
    const e = editor("Editar Outros");
    expect(e.queryByRole("button", { name: /Arquivar|Excluir/ })).not.toBeInTheDocument();
    expect(e.getByText("Usada quando nenhuma outra serve")).toBeInTheDocument();
    expect(e.getByRole("button", { name: "Salvar categoria" })).toBeInTheDocument();
  });
});
