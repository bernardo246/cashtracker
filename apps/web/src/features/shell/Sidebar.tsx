"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Brand, BrandMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { navHref } from "@/features/period/period";
import { useTransactionSheet } from "@/features/transactions/TransactionSheetProvider";
import { cn } from "@/lib/utils";
import { isActive, NAV_ITEMS } from "./nav-items";

// Recolhida (só ícones + dica) de 768 a 1023px; completa a partir de 1024px.
export function Sidebar() {
  const pathname = usePathname();
  const params = useSearchParams();
  const { open } = useTransactionSheet();
  const active = NAV_ITEMS.findIndex((i) => isActive(pathname, i.href));
  return (
    <TooltipProvider delayDuration={200}>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-16 flex-col gap-7 bg-surface px-2 py-7 md:flex lg:w-58 lg:px-4">
        <div className="flex justify-center lg:hidden">
          <BrandMark className="size-6" />
        </div>
        <div className="hidden px-3 lg:block">
          <Brand />
        </div>
        <Button onClick={() => open()} aria-label="Novo lançamento" className="w-full px-0">
          <Plus className="size-5" aria-hidden="true" />
          <span className="hidden lg:inline">Novo lançamento</span>
        </Button>
        <nav aria-label="Navegação principal" className="relative">
          {active >= 0 ? (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-11 rounded-md bg-surface-elevated transition-transform duration-(--motion-slow) ease-(--ease-editorial)"
              style={{ transform: `translateY(${active * 100}%)` }}
            />
          ) : null}
          <ul className="relative flex flex-col">
            {NAV_ITEMS.map(({ label, href, icon: Icon }, i) => (
              <li key={href}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      href={navHref(href, params)}
                      aria-current={i === active ? "page" : undefined}
                      aria-label={label}
                      className={cn(
                        "flex h-11 items-center justify-center gap-3 rounded-md text-sm font-medium outline-none transition-colors duration-(--motion-normal) hover:text-text-primary focus-visible:ring-2 focus-visible:ring-primary lg:justify-start lg:px-3",
                        i === active ? "text-text-primary" : "text-text-secondary",
                      )}
                    >
                      <Icon className={cn("size-5 shrink-0", i === active && "text-primary")} aria-hidden="true" />
                      <span className="hidden lg:inline">{label}</span>
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="lg:hidden">
                    {label}
                  </TooltipContent>
                </Tooltip>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </TooltipProvider>
  );
}
