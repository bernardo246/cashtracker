// Gerador mínimo de PDF 1.4 (Helvetica, uma linha de texto por Tj) para testes. Sem dependências.
const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

/** `pages[i]` = linhas da página i. Página sem linhas → PDF sem nenhum operador de texto nela. */
export function buildTestPdf(pages: string[][]): Uint8Array {
  const objs: string[] = [];
  const pageIds: number[] = [];
  // 1 catálogo, 2 árvore de páginas, 3 fonte; depois página + conteúdo por página
  let next = 4;
  const pageObjs: string[] = [];
  for (const lines of pages) {
    const pageId = next++;
    const contentId = next++;
    pageIds.push(pageId);
    const stream = lines.length
      ? `BT /F1 12 Tf ${lines.map((l, i) => `1 0 0 1 50 ${750 - i * 20} Tm (${esc(l)}) Tj`).join(" ")} ET`
      : "";
    pageObjs[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    pageObjs[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  }
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  for (let id = 4; id < next; id++) objs[id] = pageObjs[id]!;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < next; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objs[id]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${next}\n0000000000 65535 f \n`;
  for (let id = 1; id < next; id++) out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
