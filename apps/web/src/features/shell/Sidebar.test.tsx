import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetMocks } from "@/features/auth/test-utils";
import { Sidebar } from "./Sidebar";

vi.mock("next/navigation", () => ({ usePathname: () => "/lancamentos/importar", useSearchParams: () => nav.params }));
const open = vi.fn();
vi.mock("@/features/transactions/TransactionSheetProvider", () => ({ useTransactionSheet: () => ({ open }) }));

beforeEach(() => {
  resetMocks();
  open.mockReset();
});

describe("Sidebar", () => {
  it("tem as 5 telas, com a atual marcada (inclusive em uma subpágina)", () => {
    render(<Sidebar />);
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("aria-label"))).toEqual([
      "Visão geral", "Lançamentos", "Gastos", "Entradas", "Ajustes",
    ]);
    expect(screen.getByRole("link", { name: "Lançamentos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Gastos" })).not.toHaveAttribute("aria-current");
  });

  it("mantém o mês escolhido ao trocar de tela", () => {
    nav.params = new URLSearchParams("mes=2026-08");
    render(<Sidebar />);
    expect(screen.getByRole("link", { name: "Gastos" })).toHaveAttribute("href", "/gastos?mes=2026-08");
  });

  it("Novo lançamento abre o painel", async () => {
    render(<Sidebar />);
    await userEvent.click(screen.getByRole("button", { name: "Novo lançamento" }));
    expect(open).toHaveBeenCalledWith();
  });
});
