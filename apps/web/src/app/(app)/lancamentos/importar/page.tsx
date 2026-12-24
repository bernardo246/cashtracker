import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { ImportFlow } from "@/features/import/ImportFlow";

export default function Page() {
  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 lg:gap-8">
      <div className="flex flex-col gap-1">
        <Link
          href="/lancamentos"
          className="inline-flex min-h-11 items-center gap-2 self-start rounded-md text-sm text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Lançamentos
        </Link>
        <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] lg:text-4xl">Importar extrato</h1>
      </div>
      <ImportFlow />
    </div>
  );
}
