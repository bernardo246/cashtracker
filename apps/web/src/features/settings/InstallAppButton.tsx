"use client";

import { Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstallPrompt } from "./useInstallPrompt";

/** "Instalar app" de /ajustes; some quando já instalado ou sem suporte. No iPhone, só dá para explicar como fazer. */
export function InstallAppButton() {
  const { platform, install } = useInstallPrompt();

  if (platform === "prompt") {
    return (
      <Button variant="ghost" onClick={() => void install()}>
        <Download className="size-5" aria-hidden="true" />
        Instalar app
      </Button>
    );
  }
  if (platform === "ios") {
    return (
      <div className="flex w-full items-start gap-3 text-sm text-text-secondary">
        <Share aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <p>Para instalar o app, toque em Compartilhar e depois em &apos;Adicionar à Tela de Início&apos;</p>
      </div>
    );
  }
  return null;
}
