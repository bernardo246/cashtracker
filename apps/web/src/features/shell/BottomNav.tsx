"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { navHref } from "@/features/period/period";
import { useTransactionSheet } from "@/features/transactions/TransactionSheetProvider";
import { cn } from "@/lib/utils";
import { isTabActive, TAB_ITEMS, type NavItem } from "./nav-items";

/** Barra inferior do celular: duas telas, o + no centro e mais duas telas. */
export function BottomNav() {
  const pathname = usePathname();
  const params = useSearchParams();
  const { open } = useTransactionSheet();

  const tab = ({ label, href, icon: Icon }: NavItem) => {
    const active = isTabActive(pathname, href);
    return (
      <li key={href}>
        <Link
          href={navHref(href, params)}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-xs tracking-[-0.02em] outline-none transition-colors duration-(--motion-normal) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
            active ? "text-primary" : "text-text-secondary",
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
          <span>{label}</span>
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label="Navegação principal" className="fixed inset-x-0 bottom-0 z-40 bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid h-(--tabbar-height) grid-cols-[1fr_1fr_72px_1fr_1fr] items-center px-1 pb-2">
        {TAB_ITEMS.slice(0, 2).map(tab)}
        <li className="flex justify-center">
          <button
            type="button"
            onClick={() => open()}
            aria-label="Novo lançamento"
            className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none transition-[background-color,transform] duration-(--motion-normal) hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:scale-[0.98]"
          >
            <Plus className="size-6.5" aria-hidden="true" />
          </button>
        </li>
        {TAB_ITEMS.slice(2).map(tab)}
      </ul>
    </nav>
  );
}
