// Inspetor de extratos: imprime o arquivo MASCARADO (dígitos → 9, letras fora da lista → X/x).
// Uso: pnpm --filter @cash/web import:inspect <arquivo>. Nunca imprime nada sem máscara.
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { decodeStatementBytes, maskStatementText } from "@cash/shared";

const file = process.argv[2];
if (!file) {
  console.error("Uso: import:inspect <arquivo .ofx|.csv|.txt|.pdf>");
  process.exit(1);
}

const bytes = new Uint8Array(await readFile(file));
const ext = extname(file).toLowerCase();
let lines;
if (ext === ".pdf") {
  const { readPdfLinesNode } = await import("./pdf-node.mjs");
  lines = await readPdfLinesNode(bytes);
} else {
  lines = decodeStatementBytes(bytes).split(/\r?\n/);
}
lines.forEach((l, i) => console.log(`${String(i + 1).padStart(4)}: ${maskStatementText(l)}`));
