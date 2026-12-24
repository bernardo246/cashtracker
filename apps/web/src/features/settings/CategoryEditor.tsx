"use client";

import {
  CATEGORY_COLORS, CATEGORY_ICONS, categoryCreateInput, categoryUpdateInput,
  type CategoryDto, type TransactionType,
} from "@cash/shared";
import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, FormAlert } from "@/features/auth/Field";
import { useAuthForm } from "@/features/auth/useAuthForm";
import { validate } from "@/features/auth/validation";
import { CategoryIcon } from "@/features/transactions/category-icon";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { COLOR_NAMES } from "./color-names";
import { useCreateCategory, useDeleteCategory, useUpdateCategory } from "./queries";

interface CategoryEditorProps {
  type: TransactionType;
  /** Sem categoria, cria uma nova. */
  category?: CategoryDto;
  onClose: () => void;
}

/** Edição de categoria na própria página, logo abaixo dos blocos. */
export function CategoryEditor({ type, category, onClose }: CategoryEditorProps) {
  const ref = useRef<HTMLElement>(null);
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState<string>(category?.icon ?? CATEGORY_ICONS[0]);
  const [color, setColor] = useState<string>(category?.color ?? CATEGORY_COLORS[0]);
  const [deleting, setDeleting] = useState(false);
  const { pending, error, fields, submit } = useAuthForm();
  const create = useCreateCategory();
  const update = useUpdateCategory();

  useEffect(() => ref.current?.scrollIntoView?.({ block: "nearest" }), []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const overrides = { name: "Informe o nome (até 40 caracteres)" };
    const created = category ? null : validate(categoryCreateInput, { name, type, icon, color }, overrides);
    const updated = category ? validate(categoryUpdateInput, { name, icon, color }, overrides) : null;
    const ok = await submit(created?.errors ?? updated?.errors ?? {}, async () => {
      if (category && updated?.data) await update.mutateAsync({ id: category.id, input: updated.data });
      else if (created?.data) await create.mutateAsync(created.data);
    });
    if (ok) {
      toast.success("Categoria salva");
      onClose();
    }
  }

  async function toggleArchive(c: CategoryDto) {
    const ok = await submit({}, async () => {
      await update.mutateAsync({ id: c.id, input: { archived: !c.archived } });
    });
    if (ok) {
      toast.success(c.archived ? "Categoria desarquivada" : "Categoria arquivada");
      onClose();
    }
  }

  return (
    <section
      ref={ref}
      aria-label={category ? `Editar ${category.name}` : "Nova categoria"}
      // a margem de rolagem livra a barra inferior do celular
      className="animate-in scroll-mt-6 scroll-mb-[calc(var(--tabbar-height)+1.5rem+env(safe-area-inset-bottom))] rounded-xl bg-surface p-5 duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2 md:scroll-mb-6"
    >
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-5">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <Field
          name="category-name"
          label="Nome da categoria"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="off"
          error={fields.name}
          hint={category?.isFallback ? "Usada quando nenhuma outra serve" : undefined}
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Cor</legend>
          <div className="-ml-2 flex flex-wrap gap-1">
            {CATEGORY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={COLOR_NAMES[c]}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span
                  className={cn(
                    "size-6.5 rounded-full transition-shadow duration-(--motion-normal)",
                    color === c && "ring-2 ring-text-primary ring-offset-[3px] ring-offset-surface",
                  )}
                  style={{ backgroundColor: c }}
                />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Ícone</legend>
          <div className="grid grid-cols-[repeat(auto-fill,44px)] gap-1.5">
            {CATEGORY_ICONS.map((i) => (
              <button
                key={i}
                type="button"
                aria-label={i}
                aria-pressed={icon === i}
                onClick={() => setIcon(i)}
                style={icon === i ? { color } : undefined}
                className={cn(
                  "flex size-11 items-center justify-center rounded-md border border-transparent text-text-secondary outline-none transition-colors duration-(--motion-normal) hover:bg-surface-elevated hover:text-text-primary focus-visible:ring-2 focus-visible:ring-primary",
                  icon === i && "border-primary bg-surface-elevated",
                )}
              >
                <CategoryIcon name={i} className="size-5" />
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
            Salvar categoria
          </Button>
          {/* "Outros" é o destino garantido da importação: não pode ser arquivada nem excluída */}
          {category && !category.isFallback ? (
            <>
              <Button type="button" variant="ghost" disabled={pending} onClick={() => void toggleArchive(category)}>
                {category.archived ? "Desarquivar" : "Arquivar"}
              </Button>
              <Button type="button" variant="ghost" className="text-danger hover:text-danger" disabled={pending} onClick={() => setDeleting(true)}>
                Excluir
              </Button>
            </>
          ) : null}
        </div>
      </form>
      {deleting && category ? <DeleteDialog category={category} onClose={() => setDeleting(false)} onDone={onClose} /> : null}
    </section>
  );
}

function DeleteDialog({ category, onClose, onDone }: { category: CategoryDto; onClose: () => void; onDone: () => void }) {
  const remove = useDeleteCategory();
  const update = useUpdateCategory();
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const pending = remove.isPending || update.isPending;

  async function run(action: () => Promise<unknown>, done: string) {
    setError(null);
    try {
      await action();
      toast.success(done);
      onDone();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? { code: err.code, message: err.message }
          : { code: "UNKNOWN", message: "Algo deu errado. Tente novamente." },
      );
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Excluir categoria</DialogTitle>
        <DialogDescription>
          Excluir &ldquo;{category.name}&rdquo;? Esta ação não pode ser desfeita.
        </DialogDescription>
        {error ? <FormAlert>{error.message}</FormAlert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>Cancelar</Button>
          {error?.code === "CATEGORY_IN_USE" ? (
            <Button
              disabled={pending}
              onClick={() =>
                void run(() => update.mutateAsync({ id: category.id, input: { archived: true } }), "Categoria arquivada")
              }
            >
              Arquivar
            </Button>
          ) : (
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => void run(() => remove.mutateAsync(category.id), "Categoria excluída")}
            >
              Excluir
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
