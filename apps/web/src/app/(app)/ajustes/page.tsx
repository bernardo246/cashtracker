import { ImportHistory } from "@/features/import/ImportHistory";
import { CategoryManager } from "@/features/settings/CategoryManager";
import { ChartStylePicker } from "@/features/settings/ChartStylePicker";
import { ProfileForm } from "@/features/settings/ProfileForm";

export default function Page() {
  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] lg:text-4xl">Ajustes</h1>
      <div className="grid animate-in gap-10 duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)] xl:gap-18">
        <ProfileForm />
        <div className="flex min-w-0 flex-col gap-10">
          <CategoryManager />
          <ChartStylePicker />
          <section aria-labelledby="imports-title" className="flex min-w-0 flex-col gap-2">
            <h2 id="imports-title" className="text-lg font-semibold tracking-[-0.01em]">
              Importações
            </h2>
            <ImportHistory />
          </section>
        </div>
      </div>
    </div>
  );
}
