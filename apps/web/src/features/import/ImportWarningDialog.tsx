"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Aviso exibido a cada arquivo anexado (spec §9). O "Processar" só libera depois do OK. */
export function ImportWarningDialog({ open, onConfirm, onCancel }: { open: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2">
          <TriangleAlert className="size-5 text-warning" aria-hidden="true" />
          Antes de processar
        </DialogTitle>
        <DialogDescription className="sr-only">Leia os avisos e confirme para liberar o processamento.</DialogDescription>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text-secondary">
          <li>Confira se este período já foi importado.</li>
          <li>
            Descrições sem categoria conhecida podem ser enviadas a uma IA externa (sem CPF, conta ou saldo). O serviço de
            IA pode guardar esse texto.
          </li>
        </ul>
        <Button onClick={onConfirm} className="w-full sm:w-auto sm:self-end sm:px-8">
          OK
        </Button>
      </DialogContent>
    </Dialog>
  );
}
