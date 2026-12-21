// Prévia LOCAL do que a importação enviaria à IA, depois da remoção de dados pessoais.
// Nunca acessa a rede. Grava um log por arquivo numa pasta que precisa estar fora do git.
// Uso: pnpm --filter @cash/web import:preview <arquivo-ou-pasta> [--tipo todas|saidas|entradas] [--comparar] [--saida <pasta>]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import {
  AI_CHUNK_SIZE, CATEGORIZE_SYSTEM_PROMPT, DEFAULT_AI_MODELS, DEFAULT_CATEGORIES, buildAiRequestBody, EXTRACT_SYSTEM_PROMPT, buildCategorizePayload,
  buildExtractPayload, chunk, csvToRows, decodeStatementBytes, detectCsvMapping, findPeriod, matchRule,
  parseOfx, parsePdfLines, readCsvTable, redactionDiff,
} from "@cash/shared";
import { readPdfLinesNode } from "./pdf-node.mjs";

// Cores só no terminal de verdade (e respeitando NO_COLOR); redirecionado, usa marcação de texto estilo "word diff".
const COLOR = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, t) => (COLOR ? `\x1b[${code}m${t}\x1b[0m` : t);
const removedMark = (t) => (COLOR ? paint("1;4;31", t) : `[-${t}-]`);
const addedMark = (t) => (COLOR ? paint("1;32", t) : `{+${t}+}`);

/** Linhas "− antes / + depois" (ou "= igual") de um texto que iria para a IA. */
function diffLines(n, text, color) {
  const d = redactionDiff(text);
  const num = String(n).padStart(4);
  if (!d.changed) return [`${num} ${color ? paint("2", `= ${d.before}`) : `= ${d.before}`}`];
  const before = d.parts.map((p) => (p.kind === "same" ? p.text : (color ? removedMark : (t) => `[-${t}-]`)(p.text))).join("");
  const after = d.after === "[removido]"
    ? "(linha descartada, não vai para a IA)"
    : d.parts.map((p) => (p.kind === "same" ? p.text : (color ? addedMark : (t) => `{+${t}+}`)(p.replacement))).join("");
  return [`${num} ${color ? paint("31", "−") : "−"} ${before}`, `     ${color ? paint("32", "+") : "+"} ${after}`];
}

function diffBlock(title, texts, color) {
  if (!texts.length) return [];
  const out = [`  ${title} (${texts.length} linhas)`];
  texts.forEach((t, k) => out.push(...diffLines(k + 1, t, color)));
  return [...out, ""];
}

const SUPPORTED = new Set([".ofx", ".csv", ".txt", ".pdf"]);
// pnpm --filter roda o script em apps/web; caminhos relativos valem a partir de onde o comando foi chamado
const BASE = process.env.INIT_CWD ?? process.cwd();
const DEFAULT_OUT = fileURLToPath(new URL("../../../docs/modelos_extrato/_previa-ia/", import.meta.url));

function parseArgs(argv) {
  const opts = { target: null, tipo: "todas", comparar: false, saida: DEFAULT_OUT };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--comparar") opts.comparar = true;
    else if (a === "--tipo") opts.tipo = argv[++i];
    else if (a === "--saida") opts.saida = resolve(BASE, argv[++i]);
    else opts.target = resolve(BASE, a);
  }
  if (!opts.target || !["todas", "saidas", "entradas"].includes(opts.tipo)) {
    console.error("Uso: import:preview <arquivo-ou-pasta> [--tipo todas|saidas|entradas] [--comparar] [--saida <pasta>]");
    process.exit(1);
  }
  return opts;
}

/** A saída precisa ser ignorada pelo git (ou estar fora de qualquer repositório). */
function assertSafeOutput(dir) {
  let probe = dir;
  while (!existsSync(probe)) probe = dirname(probe);
  const r = spawnSync("git", ["-C", probe, "check-ignore", "-q", dir]);
  if (r.status === 0 || r.status === 128) return; // ignorada | fora de repositório
  console.error("A pasta de saída precisa estar fora do git (ex.: docs/modelos_extrato/_previa-ia).");
  process.exit(1);
}

function askHidden(question) {
  if (!process.stdin.isTTY) return Promise.resolve(null);
  return new Promise((done) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, (v) => { rl.close(); process.stdout.write("\n"); done(v); });
  });
}

async function readPdf(file, bytes) {
  try {
    return await readPdfLinesNode(bytes);
  } catch (err) {
    if (err?.name !== "PasswordException") throw err;
    const pw = await askHidden(`Senha do PDF ${basename(file)} (não é gravada): `);
    if (pw === null) throw new Error("PDF com senha: rode no terminal para digitar a senha.", { cause: err });
    return await readPdfLinesNode(bytes, pw);
  }
}

const CATEGORIES = DEFAULT_CATEGORIES.map((c, k) => ({ id: `cat-${k + 1}`, name: c.name, type: c.type }));
// Mesmos modelos da API: OPENROUTER_MODEL / OPENROUTER_FALLBACK_MODEL do ambiente, se houver; senão os padrões.
const MODELS = {
  primary: process.env.OPENROUTER_MODEL || DEFAULT_AI_MODELS.primary,
  fallback: process.env.OPENROUTER_FALLBACK_MODEL || DEFAULT_AI_MODELS.fallback,
};
const ALLOW_DATA_COLLECTION = process.env.OPENROUTER_ALLOW_DATA_COLLECTION === "true";
const requestBody = (system, data) =>
  buildAiRequestBody(MODELS, system, data, { allowDataCollection: ALLOW_DATA_COLLECTION });

async function previewFile(file, opts) {
  const name = basename(file);
  const ext = extname(file).toLowerCase();
  const bytes = new Uint8Array(readFileSync(file));
  const summary = [`arquivo: ${name}`];
  let rows = [];
  let skipped = 0;
  let candidates = [];
  let period;

  if (ext === ".ofx") {
    ({ rows, skipped } = parseOfx(decodeStatementBytes(bytes)));
    period = findPeriod(name);
    summary.push("formato: OFX");
  } else if (ext === ".pdf") {
    const lines = await readPdf(file, bytes);
    period = findPeriod(`${name}\n${lines.join("\n")}`);
    summary.push("formato: PDF");
    if (!period) summary.push("período: não detectado (o app pediria mês/ano; nada iria para a IA de extração)");
    else ({ rows, skipped, candidates } = parsePdfLines(lines, period));
  } else {
    const table = readCsvTable(decodeStatementBytes(bytes));
    const mapping = detectCsvMapping(table);
    period = findPeriod(`${name}\n${table.preamble.join("\n")}`);
    summary.push("formato: CSV/TXT");
    if (!mapping) summary.push("colunas: não detectadas (o app pediria o mapeamento)");
    else ({ rows, skipped } = csvToRows(table, mapping));
  }
  if (period) summary.push(`período: ${period.from} a ${period.to}`);

  const wanted = opts.tipo === "saidas" ? "expense" : opts.tipo === "entradas" ? "income" : null;
  const filtered = wanted ? rows.filter((r) => r.type === wanted) : rows;
  const active = new Set(CATEGORIES.map((c) => `${c.type}:${c.name}`));
  const ruled = filtered.filter((r) => {
    const cat = matchRule(r.description, r.type);
    return cat !== null && active.has(`${r.type}:${cat}`);
  });
  const pending = filtered.filter((r) => !ruled.includes(r));

  const requests = [];
  for (const part of chunk(pending, AI_CHUNK_SIZE)) {
    const { data } = buildCategorizePayload(part, CATEGORIES);
    requests.push({ kind: "categorização", body: requestBody(CATEGORIZE_SYSTEM_PROMPT, data) });
  }
  let droppedLines = 0;
  for (const part of chunk(candidates, AI_CHUNK_SIZE)) {
    const { data, dropped } = buildExtractPayload(part);
    droppedLines += dropped;
    if (data.lines.length) requests.push({ kind: "extração de PDF", body: requestBody(EXTRACT_SYSTEM_PROMPT, data) });
  }

  summary.push(
    `linhas lidas: ${rows.length}`,
    `linhas puladas (saldos, vazias, inválidas): ${skipped}`,
    `filtro de tipo: ${opts.tipo} → ${filtered.length} linhas`,
    `linhas casadas por regra: ${ruled.length}`,
    `linhas que iriam para a IA de categorização: ${pending.length}`,
    `linhas de PDF que iriam para a IA de extração: ${candidates.length - droppedLines}`,
    `linhas de PDF descartadas pela remoção de dados: ${droppedLines}`,
    `pedidos à IA: ${requests.length}`,
  );

  const out = ["=== RESUMO ===", "(pior caso: primeira importação, sem histórico; categorias padrão)", ...summary, ""];
  requests.forEach((r, k) => {
    out.push(`=== PEDIDO ${k + 1}/${requests.length} — ${r.kind} ===`, JSON.stringify(r.body, null, 2), "");
  });
  const compare = (color) => [
    ...diffBlock("categorização", pending.map((r) => r.description), color),
    ...diffBlock("extração de PDF", candidates, color),
  ];
  if (opts.comparar) out.push("=== ANTES → DEPOIS ===", "(− antes, + o que vai para a IA, = sem alteração)", ...compare(false));
  mkdirSync(opts.saida, { recursive: true });
  const logPath = join(opts.saida, `${name}.previa-ia.log`);
  writeFileSync(logPath, out.join("\n"));
  console.log(["", ...summary, `log: ${logPath}`].join("\n"));
  if (opts.comparar) {
    console.log(["", paint("1", `━━ ${name} — o que vai para a IA ━━`), COLOR ? "(vermelho: removido · verde: o que entra no lugar)" : "(− antes, + o que vai para a IA, = sem alteração)", ...compare(COLOR)].join("\n"));
  }
}

const opts = parseArgs(process.argv.slice(2));
assertSafeOutput(opts.saida);
const files = statSync(opts.target).isDirectory()
  ? readdirSync(opts.target).filter((f) => SUPPORTED.has(extname(f).toLowerCase())).map((f) => join(opts.target, f))
  : [opts.target];
for (const f of files) {
  try {
    await previewFile(f, opts);
  } catch (err) {
    console.error(`\n${basename(f)}: ${err instanceof Error ? err.message : String(err)}`);
  }
}
