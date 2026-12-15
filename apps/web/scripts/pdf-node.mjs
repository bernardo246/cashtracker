// Leitura de PDF no Node (scripts locais): pdfjs legacy → itens com posição → linhas.
import { reconstructLines } from "@cash/shared";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export const MAX_PDF_PAGES = 50;
export const MAX_PDF_ITEMS = 20_000;

/** Itens de texto de todas as páginas. A senha só passa para o getDocument e não é guardada. */
export async function readPdfItemsNode(bytes, password) {
  const task = getDocument({ data: bytes, password, verbosity: 0 });
  const doc = await task.promise;
  if (doc.numPages > MAX_PDF_PAGES) throw new Error("Este PDF é grande demais para importar.");
  const items = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    for (const it of content.items) {
      if (!("str" in it)) continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width, page: p });
      if (items.length > MAX_PDF_ITEMS) throw new Error("Este PDF é grande demais para importar.");
    }
  }
  await task.destroy();
  return items;
}

export async function readPdfLinesNode(bytes, password) {
  return reconstructLines(await readPdfItemsNode(bytes, password));
}
