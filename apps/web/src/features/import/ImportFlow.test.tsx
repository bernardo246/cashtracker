import type { ImportSuggestResponse, ParsedRow } from "@cash/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sessionMock, sessionValue } from "@/features/auth/test-utils";
import { ApiError } from "@/lib/api-client";
import { ImportFlow } from "./ImportFlow";
import { readPdfText } from "./read-pdf";

vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./read-pdf", async (orig) => ({ ...(await orig<typeof import("./read-pdf")>()), readPdfText: vi.fn() }));

const stmt = (i: number, amount: string, memo: string) =>
  `<STMTTRN><TRNTYPE>X<DTPOSTED>2026110${i}<TRNAMT>${amount}<FITID>F${i}<MEMO>${memo}\n</STMTTRN>`;
const OFX = `OFXHEADER:100\n<OFX><BANKTRANLIST>\n${stmt(3, "-10.00", "PADARIA")}${stmt(4, "500.00", "SALARIO")}${stmt(5, "-20.00", "LOJA")}</BANKTRANLIST></OFX>`;
const ofxFile = (name = "extrato-01-11-2026-a-30-11-2026.ofx") => new File([OFX], name);

const suggestBody = () =>
  sessionMock.request.mock.calls.find(([p]) => p === "/imports/suggest")?.[1] as { json: { rows: ParsedRow[] } } | undefined;

beforeEach(() => {
  sessionMock.request.mockReset();
  sessionMock.request.mockImplementation((path: string, opts?: { json?: { rows?: ParsedRow[]; lines?: string[] } }) => {
    if (path === "/imports/suggest") {
      const rows = opts?.json?.rows ?? [];
      return Promise.resolve<ImportSuggestResponse>({
        rows: rows.map((_, index) => ({ index, categoryId: "c1", source: "padrao", duplicate: false, transfer: false })),
        aiFailed: false,
      });
    }
    if (path.startsWith("/categories")) return Promise.resolve([]);
    if (path === "/imports/pdf-extract") return Promise.resolve({ rows: [] });
    return Promise.resolve({});
  });
});
afterEach(() => vi.restoreAllMocks());

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

async function choose(file: File) {
  await userEvent.upload(screen.getByLabelText("Arquivo do extrato"), file);
}
const okWarning = async () => {
  const dialog = await screen.findByRole("dialog", { name: "Antes de processar" });
  await userEvent.click(within(dialog).getByRole("button", { name: "OK" }));
};
// hidden: com o aviso (modal) aberto, o resto da tela fica aria-hidden, como deve
const processar = () => screen.getByRole("button", { name: "Processar", hidden: true });

describe("ImportFlow", () => {
  it("Processar fica desabilitado até OK no aviso", async () => {
    wrap(<ImportFlow />);
    expect(processar()).toBeDisabled();
    await choose(ofxFile());
    expect(processar()).toBeDisabled();
    await okWarning();
    expect(processar()).toBeEnabled();
  });

  it("o aviso inclui a frase sobre a IA guardar o texto", async () => {
    wrap(<ImportFlow />);
    await choose(ofxFile());
    const dialog = await screen.findByRole("dialog", { name: "Antes de processar" });
    expect(dialog).toHaveTextContent("Confira se este período já foi importado.");
    expect(dialog).toHaveTextContent("O serviço de IA pode guardar esse texto.");
  });

  it("fechar o aviso sem OK mantém Processar desabilitado", async () => {
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await screen.findByRole("dialog", { name: "Antes de processar" });
    await userEvent.keyboard("{Escape}");
    expect(processar()).toBeDisabled();
  });

  it("trocar o arquivo exige novo OK", async () => {
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await okWarning();
    await choose(ofxFile("outro.ofx"));
    expect(processar()).toBeDisabled();
    await okWarning();
    expect(processar()).toBeEnabled();
  });

  it("processa e manda as linhas ao suggest; abre a revisão", async () => {
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await okWarning();
    await userEvent.click(processar());
    expect(await screen.findByText(/^3 linhas · /)).toBeInTheDocument();
    expect(suggestBody()?.json.rows).toHaveLength(3);
  });

  it("o corpo enviado ao suggest não contém o conteúdo bruto do arquivo", async () => {
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await okWarning();
    await userEvent.click(processar());
    await waitFor(() => expect(suggestBody()).toBeDefined());
    for (const r of suggestBody()!.json.rows) {
      expect(Object.keys(r).sort()).toEqual(["amountCents", "description", "externalId", "occurredOn", "origin", "type"]);
    }
    expect(JSON.stringify(suggestBody())).not.toContain("OFXHEADER");
  });

  it("filtro Só entradas manda ao suggest só linhas income", async () => {
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await okWarning();
    await userEvent.click(screen.getByRole("radio", { name: "Só entradas" }));
    await userEvent.click(processar());
    await waitFor(() => expect(suggestBody()).toBeDefined());
    expect(suggestBody()!.json.rows.map((r) => r.type)).toEqual(["income"]);
  });

  it("filtro sem nenhuma linha do tipo mostra a mensagem", async () => {
    const onlyExpense = new File([`OFXHEADER:100\n<OFX>${stmt(3, "-10.00", "PADARIA")}</OFX>`], "x.ofx");
    wrap(<ImportFlow />);
    await choose(onlyExpense);
    await okWarning();
    await userEvent.click(screen.getByRole("radio", { name: "Só entradas" }));
    await userEvent.click(processar());
    expect(await screen.findByText("Nenhuma entrada neste extrato.")).toBeInTheDocument();
  });

  it("429 no suggest mostra a mensagem e mantém arquivo e filtro", async () => {
    sessionMock.request.mockRejectedValue(new ApiError(429, "RATE_LIMITED", "Muitas tentativas."));
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await okWarning();
    await userEvent.click(screen.getByRole("radio", { name: "Só saídas" }));
    await userEvent.click(processar());
    expect(await screen.findByText("Você atingiu o limite de importações por hora. Tente de novo mais tarde.")).toBeInTheDocument();
    expect(screen.getByText("extrato-01-11-2026-a-30-11-2026.ofx")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Só saídas" })).toBeChecked();
    expect(processar()).toBeEnabled();
  });

  it("CSV sem colunas detectáveis mostra o passo de mapeamento com 5 linhas", async () => {
    const csv = ["Quando;O que;Quanto", ...Array.from({ length: 6 }, (_, i) => `0${i + 1}/11/2026;LOJA ${i};x-${i}0,00`)].join("\n");
    wrap(<ImportFlow />);
    await choose(new File([csv], "x.csv"));
    await okWarning();
    await userEvent.click(processar());
    const step = await screen.findByRole("region", { name: "Quais são as colunas?" });
    expect(within(step).getAllByRole("row")).toHaveLength(5);
    await userEvent.selectOptions(within(step).getByLabelText("Data"), "0");
    await userEvent.selectOptions(within(step).getByLabelText("Descrição"), "1");
    await userEvent.selectOptions(within(step).getByLabelText("Valor"), "2");
    await userEvent.click(within(step).getByRole("button", { name: "Usar estas colunas" }));
    expect(await screen.findByText(/Não encontramos movimentações/)).toBeInTheDocument();
  });

  it("candidatas de PDF chegam ao pdf-extract sem CPF", async () => {
    vi.mocked(readPdfText).mockResolvedValue({
      hasText: true, lines: ["Período: 01/11/2026 a 30/11/2026", "03/11/2026 PADARIA -10,00", "PIX FULANO 123.456.789-09 15,00"],
    });
    wrap(<ImportFlow />);
    await choose(new File(["%PDF-1.4"], "extrato.pdf"));
    await okWarning();
    expect(screen.getByText("beta")).toBeInTheDocument();
    await userEvent.click(processar());
    await waitFor(() => expect(sessionMock.request).toHaveBeenCalledWith("/imports/pdf-extract", expect.anything()));
    const body = sessionMock.request.mock.calls.find(([p]) => p === "/imports/pdf-extract")![1] as { json: { lines: string[] } };
    expect(body.json.lines).toEqual(["PIX FULANO [removido] 15,00"]);
    // a IA não devolveu essa linha: ela aparece como ignorada, não some em silêncio
    expect(await screen.findByText("1 linha ignorada")).toBeInTheDocument();
  });

  it("durante o processamento não dá para trocar o arquivo nem o filtro (senão o resultado seria de outro arquivo)", async () => {
    sessionMock.request.mockImplementation(() => new Promise(() => {}));
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await okWarning();
    await userEvent.click(processar());
    await screen.findByRole("status");
    expect(screen.getByLabelText("Arquivo do extrato")).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Só entradas" })).toBeDisabled();
  });

  it("S7: o fluxo não grava nada em localStorage nem sessionStorage", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    wrap(<ImportFlow />);
    await choose(ofxFile());
    await okWarning();
    await userEvent.click(processar());
    await screen.findByText(/^3 linhas · /);
    expect(setItem).not.toHaveBeenCalled();
  });
});
