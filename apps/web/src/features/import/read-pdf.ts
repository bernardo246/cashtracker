import { reconstructLines, type PdfTextItem } from "@cash/shared";

export const MAX_PDF_PAGES = 50;
export const MAX_PDF_ITEMS = 20_000;

export class PdfPasswordError extends Error {
  constructor(readonly incorrect: boolean) {
    super(incorrect ? "Senha do PDF incorreta." : "Este PDF tem senha.");
    this.name = "PdfPasswordError";
  }
}

export class PdfTooLargeError extends Error {
  constructor() {
    super("Este PDF é grande demais para importar.");
    this.name = "PdfTooLargeError";
  }
}

type Pdfjs = typeof import("pdfjs-dist");

// pdfjs só é baixado quando a pessoa importa um PDF (import dinâmico); o worker é servido pela mesma origem.
let loadPdfjs: () => Promise<Pdfjs> = async () => {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs;
};

/** Testes em Node trocam pelo build legacy. */
export function setPdfjsLoader(loader: () => Promise<Pdfjs>): void {
  loadPdfjs = loader;
}

/** Texto do PDF em linhas. A senha só vai para o getDocument e não é guardada. */
export async function readPdfText(bytes: Uint8Array, password?: string): Promise<{ lines: string[]; hasText: boolean }> {
  const pdfjs = await loadPdfjs();
  // pdfjs transfere o buffer para o worker; uma cópia preserva o array de quem chamou
  const task = pdfjs.getDocument({ data: bytes.slice(), password, verbosity: 0 });
  try {
    const doc = await task.promise.catch((err: unknown) => {
      const e = err as { name?: string; code?: number };
      if (e?.name === "PasswordException") throw new PdfPasswordError(e.code === 2);
      throw err;
    });
    if (doc.numPages > MAX_PDF_PAGES) throw new PdfTooLargeError();
    const items: PdfTextItem[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const content = await (await doc.getPage(p)).getTextContent();
      for (const it of content.items) {
        if (!("str" in it)) continue;
        items.push({ str: it.str, x: it.transform[4] as number, y: it.transform[5] as number, width: it.width, page: p });
        if (items.length > MAX_PDF_ITEMS) throw new PdfTooLargeError();
      }
    }
    const lines = reconstructLines(items);
    return { lines, hasText: lines.length > 0 };
  } finally {
    await task.destroy();
  }
}
