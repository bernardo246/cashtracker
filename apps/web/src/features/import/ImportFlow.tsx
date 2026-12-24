"use client";

import { MAX_IMPORT_ROWS, type CsvMapping, type CsvTable } from "@cash/shared";
import { LoaderCircle } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormAlert } from "@/features/auth/Field";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { ColumnMappingStep } from "./ColumnMappingStep";
import { ImportWarningDialog } from "./ImportWarningDialog";
import {
  applyTypeFilter, MESSAGES, processFile, redactCandidates, type Period, type ProcessedImport, type TypeFilter,
} from "./process-file";
import { usePdfExtract, useSuggestImport } from "./queries";
import { ReviewStep } from "./ReviewStep";

const FILTERS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "Saídas e entradas" },
  { value: "expense", label: "Só saídas" },
  { value: "income", label: "Só entradas" },
];
const RATE_LIMITED = "Você atingiu o limite de importações por hora. Tente de novo mais tarde.";
const GENERIC = "Não foi possível processar o extrato. Tente novamente.";

type Step =
  | { kind: "idle" }
  | { kind: "processing" }
  | { kind: "mapping"; table: CsvTable }
  | { kind: "password"; incorrect: boolean }
  | { kind: "period" }
  | { kind: "done"; result: ProcessedImport };

const monthPeriod = (month: string): Period => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
};

export function ImportFlow() {
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [warningOpen, setWarningOpen] = useState(false);
  const [filter, setFilter] = useState<TypeFilter>("all");
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [month, setMonth] = useState("");
  const suggest = useSuggestImport();
  const pdfExtract = usePdfExtract();

  const chooseFile = (f: File | null) => {
    setFile(f);
    setAcknowledged(false);
    setWarningOpen(f !== null);
    setStep({ kind: "idle" });
    setError(null);
    setPassword("");
    setMonth("");
  };

  async function run(opts: { password?: string; period?: Period; mapping?: CsvMapping } = {}) {
    if (!file) return;
    setError(null);
    setStep({ kind: "processing" });
    try {
      const read = await processFile(file, opts);
      if (read.kind === "error") return fail(read.message);
      if (read.kind === "needs-mapping") return setStep({ kind: "mapping", table: read.table });
      if (read.kind === "needs-password") return setStep({ kind: "password", incorrect: read.incorrect });
      if (read.kind === "needs-period") return setStep({ kind: "period" });

      let rows = read.rows;
      // o que nem a IA ler aparece como ignorado, não some
      let skipped = read.skipped + read.candidates.length;
      const lines = redactCandidates(read.candidates);
      if (lines.length && read.period) {
        const extra = await pdfExtract.mutateAsync({ lines, periodFrom: read.period.from, periodTo: read.period.to });
        rows = [...rows, ...extra.rows];
        skipped -= extra.rows.length;
      }
      rows = applyTypeFilter(rows, filter);
      if (!rows.length) {
        return fail(filter === "expense" ? "Nenhuma saída neste extrato." : filter === "income" ? "Nenhuma entrada neste extrato." : MESSAGES.empty);
      }
      if (rows.length > MAX_IMPORT_ROWS) return fail(MESSAGES.tooMany);
      const suggestion = await suggest.mutateAsync(rows);
      setStep({
        kind: "done",
        result: { fileName: file.name, format: read.format, typeFilter: filter, rows, suggestion, skipped, statedTotals: read.statedTotals },
      });
    } catch (err) {
      fail(err instanceof ApiError ? (err.status === 429 ? RATE_LIMITED : err.message) : GENERIC);
    }
  }

  function fail(message: string) {
    setError(message);
    setStep({ kind: "idle" });
  }

  if (step.kind === "done") return <ReviewStep result={step.result} onReset={() => chooseFile(null)} />;

  const busy = step.kind === "processing";
  const isPdf = file?.name.toLowerCase().endsWith(".pdf") ?? false;

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <label htmlFor={inputId} className="text-sm font-medium">Arquivo do extrato</label>
          <input
            id={inputId}
            type="file"
            disabled={busy}
            accept=".ofx,.csv,.txt,.pdf"
            onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
            className="w-full min-w-0 cursor-pointer rounded-lg border border-dashed border-border p-3 text-sm text-text-secondary outline-none transition-colors duration-(--motion-normal) file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border-0 file:bg-surface-elevated file:px-4.5 file:font-semibold file:text-text-primary hover:border-text-muted focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
          />
          {file ? (
            <p className="flex items-center gap-2 text-sm text-text-secondary">
              <span className="min-w-0 truncate">{file.name}</span>
              {isPdf ? <span className="rounded-sm bg-warning/20 px-1.5 py-0.5 text-xs text-warning">beta</span> : null}
            </p>
          ) : (
            <p className="text-sm text-text-secondary">OFX, CSV, TXT ou PDF do seu banco. O arquivo é lido no seu aparelho e não é enviado.</p>
          )}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">O que importar</legend>
          <div className="grid auto-cols-fr grid-flow-col rounded-lg bg-surface p-1 md:w-fit">
            {FILTERS.map((f) => (
              <label
                key={f.value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-center rounded-md px-2 text-center text-sm leading-tight font-medium transition-colors duration-(--motion-normal) has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary md:px-4.5",
                  filter === f.value ? "bg-surface-elevated text-text-primary" : "text-text-secondary hover:text-text-primary",
                )}
              >
                <input type="radio" name="type-filter" className="sr-only" value={f.value} checked={filter === f.value} disabled={busy} onChange={() => setFilter(f.value)} />
                {f.label}
              </label>
            ))}
          </div>
        </fieldset>

        {step.kind === "password" ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void run({ password });
            }}
          >
            <Field
              name="pdf-password"
              label="Senha do PDF"
              type="password"
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={step.incorrect ? "Senha incorreta." : undefined}
              hint="Usada só para abrir o arquivo aqui; não é guardada nem enviada."
            />
            <Button type="submit" disabled={!password} className="w-full md:w-auto md:self-start">Abrir PDF</Button>
          </form>
        ) : null}

        {step.kind === "period" ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (month) void run({ period: monthPeriod(month) });
            }}
          >
            <Field name="statement-month" label="Mês do extrato" type="month" value={month} onChange={(e) => setMonth(e.target.value)}
              hint="Não achamos o período no PDF. Informe o mês das movimentações." />
            <Button type="submit" disabled={!month} className="w-full md:w-auto md:self-start">Continuar</Button>
          </form>
        ) : null}

        {error ? <FormAlert>{error}</FormAlert> : null}

        <div className="flex flex-col gap-2 md:items-start">
          <Button onClick={() => void run()} disabled={!file || !acknowledged || busy} size="pill" className="w-full md:w-auto md:min-w-48">
            {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
            Processar
          </Button>
          {busy ? <p className="text-sm text-text-secondary" role="status">Processando… isso pode levar alguns segundos.</p> : null}
        </div>
      </section>

      {step.kind === "mapping" ? <ColumnMappingStep table={step.table} onConfirm={(mapping) => void run({ mapping })} /> : null}

      <ImportWarningDialog
        open={warningOpen}
        onConfirm={() => {
          setAcknowledged(true);
          setWarningOpen(false);
        }}
        onCancel={() => setWarningOpen(false)}
      />
    </div>
  );
}
