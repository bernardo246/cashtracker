import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Segmented } from "./segmented";

describe("Segmented", () => {
  it("com onChange são botões, com o ativo pressionado", async () => {
    const onChange = vi.fn();
    render(
      <Segmented label="Tipo" value="expense" onChange={onChange} options={[{ value: "expense", label: "Saídas" }, { value: "income", label: "Entradas" }]} />,
    );
    expect(screen.getByRole("group", { name: "Tipo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saídas" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Entradas" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "Entradas" }));
    expect(onChange).toHaveBeenCalledWith("income");
  });

  it("com href são links, com aria-current no ativo", () => {
    render(
      <Segmented
        label="Relatório"
        value="income"
        options={[{ value: "expense", label: "Gastos", href: "/gastos?mes=2026-08" }, { value: "income", label: "Entradas", href: "/entradas" }]}
      />,
    );
    expect(screen.getByRole("link", { name: "Gastos" })).toHaveAttribute("href", "/gastos?mes=2026-08");
    expect(screen.getByRole("link", { name: "Gastos" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Entradas" })).toHaveAttribute("aria-current", "page");
  });

  it("os alvos têm pelo menos 44px", () => {
    render(<Segmented label="Tipo" value="a" onChange={() => {}} options={[{ value: "a", label: "A" }]} />);
    expect(screen.getByRole("button", { name: "A" })).toHaveClass("min-h-11");
  });
});
