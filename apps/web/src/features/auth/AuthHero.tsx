import { Brand } from "@/components/brand";

export function AuthHero({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="flex flex-col gap-5 lg:gap-7">
      <Brand size={28} />
      <div className="flex flex-col gap-3">
        <h1 className="text-[40px] leading-[1.02] font-bold tracking-[-0.04em] text-balance lg:text-[52px]">{title}</h1>
        {subtitle ? <p className="text-text-secondary">{subtitle}</p> : null}
      </div>
    </header>
  );
}
