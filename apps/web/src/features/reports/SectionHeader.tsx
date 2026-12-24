import Link from "next/link";

/** Título de seção com um link à direita. */
export function SectionHeader({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
      <Link
        href={href}
        className="inline-flex min-h-11 items-center rounded-md px-1 text-sm font-medium text-primary outline-none hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-primary"
      >
        {link}
      </Link>
    </div>
  );
}
