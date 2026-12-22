// Confere LOCALMENTE os leitores contra os seus extratos: só contagens, período e somas. Nunca imprime descrições. Sem rede.
// Uso: pnpm --filter @cash/web import:check <pasta>
import { readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { formatBrl } from "@cash/shared";
import { BASE, readStatement, SUPPORTED } from "./read-statement.mjs";

const dir = process.argv[2] && resolve(BASE, process.argv[2]);
if (!dir || !statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error("Uso: import:check <pasta>\nA pasta precisa existir e ter arquivos .ofx, .csv, .txt ou .pdf.");
  process.exit(1);
}

const br = (iso) => iso.split("-").reverse().join("/");
const sum = (rows, type) => formatBrl(rows.reduce((a, r) => (r.type === type ? a + r.amountCents : a), 0));
const COLUMNS = { date: "data", description: "descrição", amount: "valor", debit: "débito", credit: "crédito" };

for (const name of readdirSync(dir).filter((f) => SUPPORTED.has(extname(f).toLowerCase())).sort()) {
  try {
    const r = await readStatement(join(dir, name));
    const dates = r.rows.map((x) => x.occurredOn).sort();
    const period = r.period ?? (dates.length ? { from: dates[0], to: dates.at(-1) } : null);
    const columns = r.mapping
      ? Object.entries(COLUMNS).filter(([k]) => r.mapping[k] !== null)
        .map(([k, label]) => `${label}=${r.mapping[k] + 1}${r.header ? ` (${r.header[r.mapping[k]]})` : ""}`).join(", ")
      : null;
    console.log(["", name, `  formato: ${r.format}`,
      ...(columns ? [`  colunas: ${columns}`] : r.mapping === null ? ["  colunas: não detectadas (o app pediria o mapeamento)"] : []),
      `  linhas: ${r.rows.length} · puladas: ${r.skipped} · candidatas: ${r.candidates.length}`,
      `  período: ${period ? `${br(period.from)} a ${br(period.to)}` : "não detectado"}`,
      `  saídas: ${sum(r.rows, "expense")}`, `  entradas: ${sum(r.rows, "income")}`].join("\n"));
  } catch (err) {
    console.error(`\n${name}: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}
