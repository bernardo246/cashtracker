"use client";

import { updateMeInput } from "@cash/shared";
import { LoaderCircle, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FormAlert } from "@/features/auth/Field";
import { useAuthForm } from "@/features/auth/useAuthForm";
import { validate } from "@/features/auth/validation";
import { useSession } from "@/lib/session";
import { InstallAppButton } from "./InstallAppButton";
import { useUpdateProfile } from "./queries";

export function ProfileForm() {
  const session = useSession();
  const { user } = session;
  const router = useRouter();
  const [name, setName] = useState(user?.name ?? "");
  const { pending, error, fields, submit } = useAuthForm();
  const update = useUpdateProfile();

  if (!user) return null;
  const methods = [user.hasGoogle ? "Google" : null, user.hasPassword ? "senha" : null].filter(Boolean);
  const initial = (user.name.trim() || user.email).charAt(0).toLocaleUpperCase("pt-BR");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { data, errors } = validate(updateMeInput, { name });
    const ok = await submit(errors, async () => {
      if (data) await update.mutateAsync(data.name);
    });
    if (ok) toast.success("Nome atualizado");
  }

  async function onLogout() {
    await session.logout();
    router.replace("/login");
  }

  return (
    <section aria-label="Perfil" className="flex min-w-0 flex-col gap-5">
      <div className="flex items-center gap-4">
        <span
          data-testid="avatar"
          aria-hidden="true"
          className="flex size-18 shrink-0 items-center justify-center rounded-full bg-primary text-[28px] font-semibold text-primary-foreground"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{user.name}</p>
          <p className="text-sm break-all text-text-secondary">{user.email}</p>
        </div>
      </div>
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex flex-col gap-5">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <Field
          name="name"
          label="Nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoComplete="name"
          error={fields.name}
        />
        <Button type="submit" variant="secondary" disabled={pending} className="w-full">
          {pending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
          {pending ? "Salvando…" : "Salvar nome"}
        </Button>
      </form>
      {methods.length ? <p className="text-sm text-text-secondary">{`Você entra com ${methods.join(" e com ")}.`}</p> : null}
      <div className="-ml-4.5 flex flex-wrap items-center gap-2 *:data-[slot=button]:shrink-0">
        <InstallAppButton />
        <Button variant="ghost" onClick={() => void onLogout()}>
          <LogOut className="size-5" aria-hidden="true" />
          Sair
        </Button>
      </div>
    </section>
  );
}
