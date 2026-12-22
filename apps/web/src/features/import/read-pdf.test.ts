// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { PdfTooLargeError, readPdfText, setPdfjsLoader } from "./read-pdf";
import { buildTestPdf } from "./test-pdf";

beforeAll(() => {
  setPdfjsLoader(() => import("pdfjs-dist/legacy/build/pdf.mjs"));
});

describe("readPdfText", () => {
  it("lê as linhas de um PDF com texto", async () => {
    const r = await readPdfText(buildTestPdf([["03/11/2026 PADARIA -48,90", "04/11/2026 IFOOD -30,00", "Total"]]));
    expect(r).toEqual({ hasText: true, lines: ["03/11/2026 PADARIA -48,90", "04/11/2026 IFOOD -30,00", "Total"] });
  });

  it("PDF sem operadores de texto → hasText false", async () => {
    expect(await readPdfText(buildTestPdf([[]]))).toEqual({ hasText: false, lines: [] });
  });

  it("S6: PDF acima de 50 páginas é recusado", async () => {
    await expect(readPdfText(buildTestPdf(Array.from({ length: 51 }, () => ["x"])))).rejects.toBeInstanceOf(PdfTooLargeError);
  });
});
