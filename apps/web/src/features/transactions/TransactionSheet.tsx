"use client";

import { currentMonthSaoPaulo, formatBrl, monthLabel, todaySaoPaulo, type CategoryDto, type TransactionDto, type TransactionType } from "@cash/shared";
import { LoaderCircle, Upload, XIcon } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPanelContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FormAlert } from "@/features/auth/Field";
import { ApiError } from "@/lib/api-client";
import { useMediaQuery } from "@/lib/use-media-query";
import { AmountInput } from "./AmountInput";
import { CategoryChips } from "./CategoryChips";
import { DateChips } from "./DateChips";
import { useCategories, useCreateTransaction, useDeleteTransaction, useUpdateTransaction } from "./queries";

export interface TransactionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction?: TransactionDto;
  /** Tipo inicial de um lançamento novo. */
  defaultType?: TransactionType;
}

export function TransactionSheet({ open, onOpenChange, transaction, defaultType }: TransactionSheetProps) {
  const desktop = useMediaQuery("(min-width: 768px)");
  // No celular não há foco automático no valor: o teclado subiria sozinho e esconderia metade do formulário.
  const onOpenAutoFocus = (e: Event) => {
    e.preventDefault();
    if (desktop) document.getElementById("amount")?.focus();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPanelContent onOpenAutoFocus={onOpenAutoFocus}>
        <header className="flex shrink-0 items-center justify-between pt-2.5 pr-2 pl-5 md:pt-5 md:pr-4 md:pb-2 md:pl-7">
          <DialogTitle>{transaction ? "Editar lançamento" : "Novo lançamento"}</DialogTitle>
          <DialogClose className="inline-flex size-11 items-center justify-center rounded-full text-text-secondary outline-none transition-colors hover:bg-surface-elevated hover:text-text-primary focus-visible:ring-2 focus-visible:ring-primary">
            <XIcon className="size-5" aria-hidden="true" />
            <span className="sr-only">Fechar</span>
          </DialogClose>
        </header>
        <DialogDescription className="sr-only">Preencha os dados do lançamento</DialogDescription>
        <TransactionForm transaction={transaction} defaultType={defaultType} onDone={() => onOpenChange(false)} />
      </DialogPanelContent>
    </Dialog>
  );
}

const TYPES = [
  { value: "expense", label: "Saída" },
  { value: "income", label: "Entrada" },
] as const;

function TransactionForm({
  transaction,
  defaultType = "expense",
  onDone,
}: {
  transaction?: TransactionDto;
  defaultType?: TransactionType;
  onDone: () => void;
}) {
  const [type, setType] = useState<TransactionType>(transaction?.type ?? defaultType);
  const [categoryId, setCategoryId] = useState<string | null>(transaction?.category.id ?? null);
  const [amountCents, setAmountCents] = useState(transaction?.amountCents ?? 0);
  const [occurredOn, setOccurredOn] = useState(transaction?.occurredOn ?? todaySaoPaulo());
  const [description, setDescription] = useState(transaction?.description ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const categories = useCategories(type);
  const create = useCreateTransaction();
  const update = useUpdateTransaction();
  const remove = useDeleteTransaction();
  const pending = create.isPending || update.isPending || remove.isPending;

  // Na edição a categoria atual aparece mesmo arquivada.
  const chips: CategoryDto[] = categories.data ?? [];
  const current = transaction?.category;
  const withCurrent =
    current && transaction.type === type && !chips.some((c) => c.id === current.id)
      ? [{ ...current, type, archived: true, isFallback: false }, ...chips]
      : chips;

  const changeType = (next: TransactionType) => {
    if (next === type) return;
    setType(next);
    setCategoryId(null);
  };

  const fail = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.fields) setErrors(err.fields);
      setFormError(err.message);
    } else {
      setFormError("Não foi possível concluir. Tente novamente.");
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (amountCents === 0) next.amountCents = "Informe um valor válido";
    if (!categoryId) next.categoryId = "Escolha uma categoria";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0 || !categoryId) return;

    const input = { type, categoryId, amountCents, occurredOn, description: description.trim() || null };
    try {
      if (transaction) await update.mutateAsync({ id: transaction.id, input });
      else await create.mutateAsync(input);
      // a fita dos meses vai até o mês atual: sem o aviso, um lançamento futuro pareceria ter sumido
      const month = occurredOn.slice(0, 7);
      toast.success(month > currentMonthSaoPaulo() ? `Lançamento salvo. Aparece em ${monthLabel(month)}` : "Lançamento salvo");
      onDone();
    } catch (err) {
      fail(err);
    }
  };

  const confirmDelete = async () => {
    if (!transaction) return;
    setFormError(null);
    try {
      await remove.mutateAsync(transaction.id);
      toast.success("Lançamento excluído");
      onDone();
    } catch (err) {
      fail(err);
    }
  };

  const saveLabel = `Salvar ${type === "income" ? "entrada" : "saída"}${amountCents ? ` de ${formatBrl(amountCents)}` : ""}`;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4.5 overflow-y-auto overscroll-contain px-5 pt-1 pb-3 md:gap-6 md:px-7 md:pt-2 md:pb-5">
        <Segmented label="Tipo" options={TYPES} value={type} onChange={changeType} />
        <AmountInput cents={amountCents} onChange={setAmountCents} type={type} error={errors.amountCents} />
        <CategoryChips
          categories={withCurrent}
          value={categoryId}
          onChange={setCategoryId}
          loading={categories.isPending}
          error={errors.categoryId}
        />
        {categories.isError ? <FormAlert>Não foi possível carregar as categorias.</FormAlert> : null}
        <DateChips value={occurredOn} onChange={setOccurredOn} error={errors.occurredOn} />
        <Field
          name="description"
          label="Descrição (opcional)"
          maxLength={140}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
        />
        {formError ? <FormAlert>{formError}</FormAlert> : null}
      </div>

      <div data-slot="sheet-footer" className="shrink-0 px-5 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-7 md:pt-3 md:pb-6">
        {confirmingDelete ? (
          <div role="alertdialog" aria-label="Confirmar exclusão" className="flex flex-col gap-3">
            <p className="text-sm">Excluir este lançamento?</p>
            <p className="sr-only">{formatBrl(transaction?.amountCents ?? 0)}</p>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" className="flex-1" onClick={() => setConfirmingDelete(false)} disabled={pending}>
                Cancelar
              </Button>
              <Button type="button" variant="danger" className="flex-1" onClick={() => void confirmDelete()} disabled={pending}>
                Excluir
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <Button type="submit" size="pill" disabled={pending} className="h-auto min-h-13 w-full py-2 whitespace-normal">
              {create.isPending || update.isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
              {saveLabel}
            </Button>
            {transaction ? (
              <Button type="button" variant="ghost" className="w-full text-danger hover:text-danger" onClick={() => setConfirmingDelete(true)} disabled={pending}>
                Excluir lançamento
              </Button>
            ) : (
              <Button asChild variant="ghost" className="w-full">
                <Link href="/lancamentos/importar" onClick={onDone}>
                  <Upload aria-hidden="true" />
                  Importar extrato
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
