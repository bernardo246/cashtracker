import type { ParsedRow } from "@cash/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyTypeFilter, MAX_FILE_BYTES, processFile, redactCandidates } from "./process-file";
import { PdfPasswordError, readPdfText } from "./read-pdf";

vi.mock("./read-pdf", async (orig) => ({ ...(await orig<typeof import("./read-pdf")>()), readPdfText: vi.fn() }));
const pdfMock = vi.mocked(readPdfText);

const stmt = (i: number, amount: string) =>
  `<STMTTRN><TRNTYPE>PAYMENT<DTPOSTED>20261103<TRNAMT>${amount}<FITID>F${i}<MEMO>LOJA ${i}\n</STMTTRN>`;
const ofx = (n: number) => `OFXHEADER:100\n<OFX><BANKTRANLIST>\n${Array.from({ length: n }, (_, i) => stmt(i, "-10.00")).join("\n")}</BANKTRANLIST></OFX>`;
const file = (content: string | Uint8Array<ArrayBuffer>, name: string) => new File([content], name);

beforeEach(() => pdfMock.mockReset());

describe("processFile", () => {
  it("OFX sintético vira rows com período tirado do nome do arquivo", async () => {
    const r = await processFile(file(ofx(2), "extrato-01-11-2026-a-30-11-2026.ofx"), {});
    expect(r).toMatchObject({ kind: "rows", format: "ofx", skipped: 0, candidates: [], period: { from: "2026-11-01", to: "2026-11-30" } });
    expect(r.kind === "rows" && r.rows).toHaveLength(2);
  });

  it("sem período no nome, usa as datas das linhas", async () => {
    const r = await processFile(file(ofx(1), "extrato.ofx"), {});
    expect(r).toMatchObject({ kind: "rows", period: { from: "2026-11-03", to: "2026-11-03" } });
  });

  it("arquivo de 5 MB + 1 byte → erro", async () => {
    const big = new File([new Uint8Array(MAX_FILE_BYTES + 1)], "x.ofx");
    expect(await processFile(big, {})).toEqual({ kind: "error", message: "Arquivo maior que 5 MB." });
  });

  it("extensão .xlsx → erro de formato", async () => {
    expect(await processFile(file("x", "extrato.xlsx"), {})).toEqual({
      kind: "error", message: "Formato não suportado. Use OFX, CSV, TXT ou PDF.",
    });
  });

  it("S6: .ofx sem OFXHEADER nem <OFX> é recusado", async () => {
    expect(await processFile(file("Data;Descrição;Valor\n03/11/2026;LOJA;-10,00", "x.ofx"), {})).toEqual({
      kind: "error", message: "O conteúdo do arquivo não corresponde ao formato.",
    });
  });

  it("S6: .pdf sem %PDF- é recusado", async () => {
    expect(await processFile(file("não sou pdf", "x.pdf"), {})).toEqual({
      kind: "error", message: "O conteúdo do arquivo não corresponde ao formato.",
    });
    expect(pdfMock).not.toHaveBeenCalled();
  });

  it("S6: .csv com byte NUL é recusado", async () => {
    expect(await processFile(file(new Uint8Array([0x61, 0x00, 0x62]), "x.csv"), {})).toMatchObject({ kind: "error" });
  });

  it("1.001 movimentações → erro de período menor", async () => {
    expect(await processFile(file(ofx(1001), "x.ofx"), {})).toEqual({
      kind: "error", message: "O extrato tem mais de 1.000 movimentações. Exporte um período menor.",
    });
  });

  it("arquivo sem movimentações → erro", async () => {
    expect(await processFile(file("OFXHEADER:100\n<OFX></OFX>", "x.ofx"), {})).toEqual({
      kind: "error", message: "Não encontramos movimentações neste arquivo. Tente o OFX ou o CSV do banco.",
    });
  });

  it("CSV sem colunas detectáveis → needs-mapping; com mapping → rows", async () => {
    const csv = "Quando;O que;Quanto\n03/11/2026;LOJA A;x10\n04/11/2026;LOJA B;x20";
    expect(await processFile(file(csv, "x.csv"), {})).toMatchObject({ kind: "needs-mapping" });
    const ok = "a;b;c\n03/11/2026;LOJA A;-10,00\n04/11/2026;LOJA B;-20,00";
    const r = await processFile(file(ok, "x.csv"), { mapping: { date: 0, description: 1, amount: 2, debit: null, credit: null } });
    expect(r.kind === "rows" && r.rows.map((x) => x.amountCents)).toEqual([1000, 2000]);
  });

  it("PDF: senha pedida, senha errada, sem texto e sem período", async () => {
    const pdf = file("%PDF-1.4 x", "extrato.pdf");
    pdfMock.mockRejectedValueOnce(new PdfPasswordError(false));
    expect(await processFile(pdf, {})).toEqual({ kind: "needs-password", incorrect: false });
    pdfMock.mockRejectedValueOnce(new PdfPasswordError(true));
    expect(await processFile(pdf, { password: "x" })).toEqual({ kind: "needs-password", incorrect: true });
    pdfMock.mockResolvedValueOnce({ lines: [], hasText: false });
    expect(await processFile(pdf, {})).toEqual({
      kind: "error", message: "Este PDF é uma imagem e não pode ser lido. Use o OFX ou o CSV do banco.",
    });
    pdfMock.mockResolvedValueOnce({ lines: ["PADARIA 10,00"], hasText: true });
    expect(await processFile(pdf, {})).toEqual({ kind: "needs-period" });
  });

  it("PDF com período: linhas reconhecidas e candidatas", async () => {
    pdfMock.mockResolvedValueOnce({ lines: ["Período: 01/11/2026 a 30/11/2026", "03/11/2026 PADARIA -10,00", "LINHA ESTRANHA 5,00"], hasText: true });
    const r = await processFile(file("%PDF-1.4", "x.pdf"), {});
    expect(r).toMatchObject({ kind: "rows", format: "pdf", candidates: ["LINHA ESTRANHA 5,00"] });
  });
});

describe("applyTypeFilter e redactCandidates", () => {
  const rows = [{ type: "expense" }, { type: "income" }] as ParsedRow[];
  it("applyTypeFilter só saídas", () => {
    expect(applyTypeFilter(rows, "expense")).toEqual([{ type: "expense" }]);
    expect(applyTypeFilter(rows, "all")).toHaveLength(2);
  });
  it("candidatas longas demais ou em excesso ficam de fora, em vez de derrubar a importação com 400", () => {
    expect(redactCandidates(["x".repeat(301), "LINHA 5,00"])).toEqual(["LINHA 5,00"]);
    expect(redactCandidates(Array.from({ length: 2001 }, () => "LINHA 5,00"))).toHaveLength(2000);
  });
  it("candidatas de PDF perdem CPF e linhas de saldo antes de sair do navegador", () => {
    expect(redactCandidates(["03/11 PIX FULANO 123.456.789-09 10,00", "SALDO DO DIA 5,00"])).toEqual(["03/11 PIX FULANO [removido] 10,00"]);
  });
});
