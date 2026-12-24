import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetMocks } from "@/features/auth/test-utils";
import { BottomNav } from "./BottomNav";

let pathname = "/gastos";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useSearchParams: () => nav.params }));
const open = vi.fn();
vi.mock("@/features/transactions/TransactionSheetProvider", () => ({ useTransactionSheet: () => ({ open }) }));

beforeEach(() => {
  resetMocks();
  open.mockReset();
  pathname = "/gastos";
});

describe("BottomNav", () => {
  it("tem 4 telas e o + no centro; Entradas fica dentro de Gastos", async () => {
    render(<BottomNav />);
    expect(screen.getByRole("navigation", { name: "Navegação principal" })).toBeInTheDocument();
    const items = screen.getAllByRole("listitem").map((li) => li.textContent || li.querySelector("button")?.getAttribute("aria-label"));
    expect(items).toEqual(["Visão geral", "Lançamentos", "Novo lançamento", "Gastos", "Ajustes"]);
    await userEvent.click(screen.getByRole("button", { name: "Novo lançamento" }));
    expect(open).toHaveBeenCalledWith();
  });

  it.each(["/gastos", "/entradas"])("em %s, Gastos é a página atual", (path) => {
    pathname = path;
    render(<BottomNav />);
    expect(screen.getByRole("link", { name: "Gastos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Visão geral" })).not.toHaveAttribute("aria-current");
  });

  it("mantém o mês escolhido ao trocar de tela", () => {
    nav.params = new URLSearchParams("mes=2026-08&tipo=saida");
    render(<BottomNav />);
    expect(screen.getByRole("link", { name: "Lançamentos" })).toHaveAttribute("href", "/lancamentos?mes=2026-08");
  });
});
