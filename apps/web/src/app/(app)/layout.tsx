"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AppShell } from "@/features/shell/AppShell";
import { useSession } from "@/lib/session";

export default function AppLayout({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "anonymous") router.replace("/login");
  }, [status, router]);

  if (status !== "authenticated") {
    return (
      // mesmas margens do AppShell, para o conteúdo não pular quando a sessão chega
      <div role="status" aria-label="Carregando" className="min-h-dvh md:pl-16 lg:pl-58">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-(--page-gutter) pt-[calc(1.5rem+env(safe-area-inset-top))] md:pt-10">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-14 w-64" />
          <Skeleton className="h-40 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      </div>
    );
  }
  return <AppShell>{children}</AppShell>;
}
