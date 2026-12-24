"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AuthArt } from "@/features/auth/AuthArt";
import { useSession } from "@/lib/session";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/visao-geral");
  }, [status, router]);

  // Durante "loading" o formulário já aparece, para não piscar.
  return (
    <main className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
      <AuthArt />
      <div className="mx-auto flex w-full max-w-[560px] flex-1 animate-in flex-col gap-5 px-5 pt-7 pb-[calc(1.75rem+env(safe-area-inset-bottom))] duration-(--motion-slow) fade-in-0 slide-in-from-bottom-2 lg:justify-center lg:gap-7 lg:px-18 lg:py-12">
        {children}
      </div>
    </main>
  );
}
