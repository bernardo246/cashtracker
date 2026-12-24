import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BigAmount, bigFontSize } from "./big-amount";

describe("BigAmount", () => {
  it("a fonte diminui com o número de caracteres e nunca passa do máximo da faixa", () => {
    expect(bigFontSize("R$ 1.000.000.000,00")).toBe("min(var(--big-max), calc(100cqw / 10.64))"); // 19 × 0,56
    expect(bigFontSize("+R$ 45,90")).toBe("min(var(--big-max), calc(100cqw / 5.04))");
  });
  it("mostra o texto com a cor do tom", () => {
    const { rerender } = render(<BigAmount data-testid="v" text="+R$ 45,90" tone="income" />);
    expect(screen.getByTestId("v")).toHaveTextContent("+R$ 45,90");
    expect(screen.getByTestId("v")).toHaveClass("text-success", "whitespace-nowrap");
    rerender(<BigAmount data-testid="v" text="−R$ 45,90" tone="expense" />);
    expect(screen.getByTestId("v")).toHaveClass("text-danger");
    rerender(<BigAmount data-testid="v" text="—" />);
    expect(screen.getByTestId("v")).toHaveClass("text-text-primary");
  });
});
