"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

// Pílula clara no centro, acima da barra inferior no celular (--toast-offset). Erros ficam em fundo escuro:
// o vermelho sobre a pílula clara não teria contraste. O container de toasts é uma região aria-live.
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-center"
      offset={{ bottom: "var(--toast-offset)" }}
      // sem left/right o sonner desloca 16px no celular e a pílula sai do centro
      mobileOffset={{ bottom: "var(--toast-offset)", left: 0, right: 0 }}
      className="toaster group"
      icons={{ success: null }}
      toastOptions={{
        classNames: {
          toast: "!inset-x-0 !mx-auto !w-fit !max-w-[calc(100%-2rem)] !rounded-(--radius-pill) !px-5 !py-3 !text-sm !shadow-none",
          title: "!font-semibold",
          error: "!border-border !bg-surface-elevated !text-danger",
        },
      }}
      style={
        {
          "--normal-bg": "var(--color-text-primary)",
          "--normal-text": "var(--color-background)",
          "--normal-border": "transparent",
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export { Toaster };
