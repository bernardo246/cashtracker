import type { CategoryDto, ImportCommitInput, ImportSuggestion, ParsedRow } from "@cash/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetMocks, sessionMock, sessionValue } from "@/features/auth/test-utils";
import { ApiError } from "@/lib/api-client";
import type { ProcessedImport } from "./process-file";
import { ReviewStep } from "./ReviewStep";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: nav.push }) }));
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (m: string) => void toastSuccess(m), error: vi.fn() } }));

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const cat = (n: number, name: string, type: "income" | "expense"): CategoryDto => ({
  id: ID(n), name, type, icon: "Wallet", color: "#3ECF8E", archived: false, isFallback: false,
});
const EXPENSES = [cat(1, "Mercado", "expense"), cat(2, "Lazer", "expense")];
const INCOMES = [cat(3, "Salário", "income")];

const row = (description: string, o: Partial<ParsedRow> = {}): ParsedRow => ({
  occurredOn: "2026-11-03", description, amountCents: 1000, type: "expense", externalId: null, origin: "ofx", ...o,
});
const sug = (index: number, o: Partial<ImportSuggestion> = {}): ImportSuggestion => ({
  index, categoryId: ID(1), source: "ia", duplicate: false, transfer: false, ...o,
});
const result = (rows: ParsedRow[], sugs: ImportSuggestion[], o: Partial<ProcessedImport> = {}): ProcessedImport => ({
  fileName: "extrato.ofx", format: "ofx", typeFilter: "all", rows, suggestion: { rows: sugs, aiFailed: false }, skipped: 0, statedTotals: {}, ...o,
});

let commitResult: () => Promise<unknown>;
beforeEach(() => {
  resetMocks();
  toastSuccess.mockReset();
  commitResult = () => Promise.resolve({ importId: ID(9), created: 2 });
  sessionMock.request.mockImplementation((path: string, opts?: { method?: string }) => {
    if (path.startsWith("/categories")) return Promise.resolve(path.includes("type=income") ? INCOMES : EXPENSES);
    if (path === "/imports" && opts?.method === "POST") return commitResult();
    return Promise.resolve({});
  });
});

const commits = () => sessionMock.request.mock.calls.filter(([p]) => p === "/imports");
const payload = () => (commits()[0]![1] as { json: ImportCommitInput }).json;

async function show(r: ProcessedImport) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spy = vi.spyOn(client, "invalidateQueries");
  render(<QueryClientProvider client={client}><ReviewStep result={r} onReset={vi.fn()} /></QueryClientProvider>);
  await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(0));
  return spy;
}
const item = (text: string) => screen.getAllByRole("listitem").find((li) => within(li).queryByText(text))!;
const text = () => document.body.textContent.replace(/\u00A0/g, " ");

describe("ReviewStep", () => {
  it("resumo soma tudo e mostra as linhas ignoradas", async () => {
    await show(result([row("A"), row("B", { type: "income", amountCents: 5000 })], [sug(0, { duplicate: true }), sug(1, { categoryId: ID(3) })], { skipped: 2 }));
    expect(text()).toContain("2 linhas · 1 possível duplicado · −R$ 10,00 / +R$ 50,00");
    expect(text()).toContain("2 linhas ignoradas");
  });

  it("banner de transferência aparece com o texto da spec", async () => {
    await show(result([row("A"), row("B"), row("C")], [sug(0, { transfer: true }), sug(1, { transfer: true }), sug(2)]));
    expect(text()).toContain(
      "2 linhas vieram desmarcadas porque parecem transferências entre suas contas ou pagamento de fatura do cartão. Se entrarem, o mesmo dinheiro conta duas vezes: como saída num extrato e entrada no outro, ou como fatura e como as compras dentro dela. Marque só se não for o caso.",
    );
    expect(within(item("A")).getByText("transferência/fatura")).toBeInTheDocument();
    expect(within(item("A")).getByRole("checkbox")).not.toBeChecked();
  });

  it("o checkbox tem área de toque de 44px e continua com o nome da linha", async () => {
    await show(result([row("A")], [sug(0)]));
    const box = screen.getByRole("checkbox", { name: "Importar A" });
    expect(box.closest("label")).toHaveClass("min-h-11", "min-w-11");
  });

  it("sem transferências não há banner", async () => {
    await show(result([row("A")], [sug(0)]));
    expect(text()).not.toContain("desmarcada");
  });

  it("linha duplicada e transferência mostra os dois selos", async () => {
    await show(result([row("A")], [sug(0, { duplicate: true, transfer: true })]));
    expect(within(item("A")).getByText(/possível duplicado/)).toBeInTheDocument();
    expect(within(item("A")).getByText("transferência/fatura")).toBeInTheDocument();
  });

  it("trocar a categoria muda o payload do commit, que leva só as linhas marcadas e os campos do contrato", async () => {
    await show(result([row("A"), row("B", { externalId: "F2" }), row("C")], [sug(0), sug(1), sug(2, { duplicate: true })], { typeFilter: "expense" }));
    await userEvent.selectOptions(within(item("B")).getByRole("combobox"), "Lazer");
    await userEvent.click(screen.getByRole("button", { name: "Salvar 2 lançamentos" }));
    await waitFor(() => expect(commits()).toHaveLength(1));
    expect(payload()).toEqual({
      fileName: "extrato.ofx", format: "ofx", typeFilter: "expense",
      rows: [{ ...row("A"), categoryId: ID(1) }, { ...row("B", { externalId: "F2" }), categoryId: ID(2) }],
    });
  });

  it("botão mostra a contagem e desabilita com 0", async () => {
    await show(result([row("A"), row("B")], [sug(0), sug(1)]));
    await userEvent.click(within(item("A")).getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Salvar 1 lançamento" })).toBeEnabled();
    await userEvent.click(within(item("B")).getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Salvar 0 lançamentos" })).toBeDisabled();
  });

  it("select só oferece categorias do tipo da linha", async () => {
    await show(result([row("A", { type: "income" })], [sug(0, { categoryId: ID(3) })]));
    await waitFor(() => expect(within(item("A")).getAllByRole("option").map((o) => o.textContent)).toEqual(["Salário"]));
  });

  it("categoria que não existe mais aparece como indisponível, sem trocar em silêncio", async () => {
    await show(result([row("A")], [sug(0, { categoryId: ID(8) })]));
    await waitFor(() => expect(within(item("A")).getByRole("combobox")).toHaveDisplayValue("Categoria indisponível"));
  });

  it("linha pdf-ai mostra o selo lido pela IA", async () => {
    await show(result([row("A", { origin: "pdf-ai" }), row("B")], [sug(0), sug(1, { source: "historico" })]));
    expect(within(item("A")).getByText("lido pela IA")).toBeInTheDocument();
    expect(within(item("B")).queryByText("lido pela IA")).not.toBeInTheDocument();
    expect(within(item("B")).getByText("histórico")).toBeInTheDocument();
  });

  it("PDF com statedTotals mostra a diferença em relação à soma extraída", async () => {
    await show(result([row("A")], [sug(0)], { format: "pdf", statedTotals: { expenseCents: 2000 } }));
    expect(text()).toContain("Diferença nas saídas: R$ 10,00");
    expect(text()).not.toContain("Diferença nas entradas");
  });

  it("aiFailed avisa que faltaram sugestões", async () => {
    await show(result([row("A")], [sug(0)], { suggestion: { rows: [sug(0)], aiFailed: true } }));
    expect(screen.getByText("Não foi possível sugerir algumas categorias.")).toBeInTheDocument();
  });

  it("CATEGORY_ARCHIVED mostra a mensagem, recarrega as categorias e mantém as linhas", async () => {
    commitResult = () => Promise.reject(new ApiError(400, "CATEGORY_ARCHIVED", "Esta categoria está arquivada."));
    const spy = await show(result([row("A"), row("B")], [sug(0), sug(1)]));
    await userEvent.click(within(item("A")).getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar 1 lançamento" }));
    expect(await screen.findByText("Esta categoria está arquivada.")).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith({ queryKey: ["categories"] });
    expect(within(item("A")).getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Salvar 1 lançamento" })).toBeEnabled();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("sucesso mostra o toast e navega para /lancamentos", async () => {
    await show(result([row("A"), row("B")], [sug(0), sug(1)]));
    await userEvent.click(screen.getByRole("button", { name: "Salvar 2 lançamentos" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/lancamentos?mes=2026-11"));
    expect(toastSuccess).toHaveBeenCalledWith("2 lançamentos importados");
  });

  it("S5: descrição '<img src=x onerror=alert(1)>' aparece como texto e não cria <img>", async () => {
    await show(result([row("<img src=x onerror=alert(1)>")], [sug(0)]));
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  it("S8: clique duplo em Salvar envia um único commit", async () => {
    commitResult = () => new Promise(() => {});
    await show(result([row("A")], [sug(0)]));
    const save = screen.getByRole("button", { name: "Salvar 1 lançamento" });
    save.click();
    save.click();
    await waitFor(() => expect(save).toBeDisabled());
    expect(commits()).toHaveLength(1);
  });
});
