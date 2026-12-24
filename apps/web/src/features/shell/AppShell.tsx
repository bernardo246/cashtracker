"use client";

import type { ReactNode } from "react";
import { TransactionSheetProvider } from "@/features/transactions/TransactionSheetProvider";
import { BottomNav } from "./BottomNav";
import { Sidebar } from "./Sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <TransactionSheetProvider>
      <Sidebar />
      <div className="md:pl-16 lg:pl-58">
        <main className="mx-auto min-h-dvh max-w-[1120px] px-(--page-gutter) pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(var(--tabbar-height)+2rem+env(safe-area-inset-bottom))] md:pt-10 md:pb-14">
          {children}
        </main>
      </div>
      <BottomNav />
    </TransactionSheetProvider>
  );
}
