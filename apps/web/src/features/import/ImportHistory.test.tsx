import type { ImportDto } from "@cash/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sessionMock, sessionValue } from "@/features/auth/test-utils";
import { ApiError } from "@/lib/api-client";
import { ImportHistory } from "./ImportHistory";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (m: string) => void toastSuccess(m), error: vi.fn() } }));

const imp = (o: Partial<ImportDto> = {}): ImportDto => ({
  id: "11111111-0000-4000-8000-000000000000", fileName: "extrato-nov.ofx", format: "ofx",
  // 23h30 de 05/11 em São Paulo já é 06/11 em UTC
  createdAt: "2026-11-06T02:30:00.000Z", rowCount: 40, remaining: 40, edited: 0, ...o,
});
let list: () => Promise<ImportDto[]>;
let undo: () => Promise<void>;
beforeEach(() => {
  toastSuccess.mockReset();
  list = () => Promise.resolve([imp()]);
  undo = () => Promise.resolve();
  sessionMock.request.mockReset();
  sessionMock.request.mockImplementation((_p: string, o?: { method?: string }) => (o?.method === "DELETE" ? undo() : list()));
});
const deletes = () => sessionMock.request.mock.calls.filter(([, o]) => (o as { method?: string } | undefined)?.method === "DELETE");

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spy = vi.spyOn(client, "invalidateQueries");
  render(<QueryClientProvider client={client}><ImportHistory /></QueryClientProvider>);
  return spy;
}
const openDialog = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Desfazer extrato-nov.ofx" }));
  return screen.findByRole("dialog", { name: "Desfazer importação" });
};

describe("ImportHistory", () => {
  it("lista arquivo, data de São Paulo e quantidade", async () => {
    show();
    const li = await screen.findByRole("listitem");
    expect(li).toHaveTextContent("extrato-nov.ofx");
    expect(li).toHaveTextContent("05/11/2026");
    expect(li).toHaveTextContent("40 lançamentos");
  });

  it("confirmação cita os editados", async () => {
    list = () => Promise.resolve([imp({ edited: 3 })]);
    show();
    expect(await openDialog()).toHaveTextContent("Apagar 40 lançamentos desta importação? 3 foram editados depois.");
  });

  it("sem editados, a confirmação não fala deles; singular correto", async () => {
    list = () => Promise.resolve([imp({ remaining: 1 })]);
    show();
    const d = await openDialog();
    expect(d).toHaveTextContent("Apagar 1 lançamento desta importação?");
    expect(d).not.toHaveTextContent("editado");
  });

  it("Desfazer chama DELETE /imports/:id, atualiza as listas e mostra o toast", async () => {
    const spy = show();
    await userEvent.click(within(await openDialog()).getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Importação desfeita"));
    expect(deletes().map(([p]) => p as string)).toEqual(["/imports/11111111-0000-4000-8000-000000000000"]);
    for (const key of ["transactions", "reports", "imports"]) expect(spy).toHaveBeenCalledWith({ queryKey: [key] });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("Cancelar não apaga nada", async () => {
    show();
    await userEvent.click(within(await openDialog()).getByRole("button", { name: "Cancelar" }));
    expect(deletes()).toEqual([]);
  });

  it("erro ao desfazer aparece e o diálogo continua aberto", async () => {
    undo = () => Promise.reject(new ApiError(404, "NOT_FOUND", "Não encontrado."));
    show();
    const d = await openDialog();
    await userEvent.click(within(d).getByRole("button", { name: "Apagar" }));
    expect(await within(d).findByText("Não encontrado.")).toBeInTheDocument();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("lote sem lançamentos restantes não pode ser desfeito", async () => {
    list = () => Promise.resolve([imp({ remaining: 0 })]);
    show();
    expect(await screen.findByRole("button", { name: "Desfazer extrato-nov.ofx" })).toBeDisabled();
  });

  it("lista vazia", async () => {
    list = () => Promise.resolve([]);
    show();
    expect(await screen.findByText("Nenhuma importação ainda.")).toBeInTheDocument();
  });

  it("falha ao carregar mostra erro, não lista vazia", async () => {
    list = () => Promise.reject(new ApiError(500, "INTERNAL_ERROR", "x"));
    show();
    expect(await screen.findByText("Não foi possível carregar as importações.")).toBeInTheDocument();
    expect(screen.queryByText("Nenhuma importação ainda.")).not.toBeInTheDocument();
  });
});
