import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ImportFlow } from "@/features/import/ImportFlow";

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link href="/lancamentos" className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-text-secondary hover:text-text-primary">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Lançamentos
      </Link>
      <h1 className="text-2xl font-semibold">Importar extrato</h1>
      <ImportFlow />
    </div>
  );
}
