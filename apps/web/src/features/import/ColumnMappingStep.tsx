"use client";

import type { CsvMapping, CsvTable } from "@cash/shared";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";

const FIELDS = [
  { key: "date", label: "Data" },
  { key: "description", label: "Descrição" },
  { key: "amount", label: "Valor" },
] as const;
type Key = (typeof FIELDS)[number]["key"];

/** Quando a detecção automática falha: a pessoa diz qual coluna é a data, a descrição e o valor (spec §4 CSV). */
export function ColumnMappingStep({ table, onConfirm }: { table: CsvTable; onConfirm: (m: CsvMapping) => void }) {
  const titleId = useId();
  const sample = table.rows.slice(0, 5);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const [chosen, setChosen] = useState<Record<Key, string>>({ date: "", description: "", amount: "" });
  const complete = FIELDS.every((f) => chosen[f.key] !== "");

  return (
    <section aria-labelledby={titleId} className="flex animate-in flex-col gap-4 duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2">
      <h2 id={titleId} className="text-lg font-semibold tracking-[-0.01em]">Quais são as colunas?</h2>
      <p className="text-sm text-text-secondary">Não reconhecemos as colunas deste arquivo. Veja as 5 primeiras linhas e indique cada uma.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <tbody>
            {sample.map((r, i) => (
              <tr key={i} className="border-b border-border">
                {Array.from({ length: width }, (_, c) => (
                  <td key={c} className="px-2 py-2 whitespace-nowrap first:pl-0">{r[c] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col gap-2 text-sm font-medium">
            <span>{f.label}</span>
            <select
              aria-label={f.label}
              value={chosen[f.key]}
              onChange={(e) => setChosen((s) => ({ ...s, [f.key]: e.target.value }))}
              className="h-12 rounded-md border border-border bg-surface px-3 text-base font-normal outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <option value="">Escolha…</option>
              {Array.from({ length: width }, (_, c) => (
                <option key={c} value={String(c)}>{`Coluna ${c + 1}`}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <Button
        disabled={!complete}
        className="w-full md:w-auto md:self-start"
        onClick={() =>
          onConfirm({ date: Number(chosen.date), description: Number(chosen.description), amount: Number(chosen.amount), debit: null, credit: null })
        }
      >
        Usar estas colunas
      </Button>
    </section>
  );
}
