"use client";

import type { ImportDto } from "@cash/shared";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { FormAlert } from "@/features/auth/Field";
import { ApiError } from "@/lib/api-client";
import { useImports, useUndoImport } from "./queries";

const DATE = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
const launches = (n: number) => `${n} ${n === 1 ? "lançamento" : "lançamentos"}`;

/** Importações feitas, com Desfazer: apaga o lote inteiro, inclusive o que foi editado depois (spec §9). */
export function ImportHistory() {
  const imports = useImports();
  const [undoing, setUndoing] = useState<ImportDto | null>(null);

  if (imports.isPending) return <Skeleton className="h-15 w-full rounded-lg" />;
  if (imports.isError) return <FormAlert>Não foi possível carregar as importações.</FormAlert>;
  if (!imports.data.length) return <p className="text-sm text-text-secondary">Nenhuma importação ainda.</p>;
  return (
    <>
      <ul className="flex flex-col">
        {imports.data.map((i) => (
          <li key={i.id} className="flex min-h-15 items-center gap-3 py-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{i.fileName}</span>
              <span className="text-sm text-text-secondary">{`${DATE.format(new Date(i.createdAt))} · ${launches(i.remaining)}`}</span>
            </div>
            <Button variant="secondary" disabled={i.remaining === 0} aria-label={`Desfazer ${i.fileName}`} onClick={() => setUndoing(i)}>
              Desfazer
            </Button>
          </li>
        ))}
      </ul>
      {undoing ? <UndoDialog item={undoing} onClose={() => setUndoing(null)} /> : null}
    </>
  );
}

function UndoDialog({ item, onClose }: { item: ImportDto; onClose: () => void }) {
  const undo = useUndoImport();
  const [error, setError] = useState<string | null>(null);
  const edited = item.edited > 0 ? ` ${item.edited} ${item.edited === 1 ? "foi editado" : "foram editados"} depois.` : "";

  async function confirm() {
    setError(null);
    try {
      await undo.mutateAsync(item.id);
      toast.success("Importação desfeita");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Algo deu errado. Tente novamente.");
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Desfazer importação</DialogTitle>
        <DialogDescription>{`Apagar ${launches(item.remaining)} desta importação?${edited}`}</DialogDescription>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={undo.isPending}>Cancelar</Button>
          <Button variant="danger" onClick={() => void confirm()} disabled={undo.isPending}>Apagar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
