import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AmountInput } from "./AmountInput";

const onChange = vi.fn();
function Harness({ start = 0, error }: { start?: number; error?: string }) {
  const [cents, setCents] = useState(start);
  return <AmountInput cents={cents} type="expense" error={error} onChange={(c) => { onChange(c); setCents(c); }} />;
}
const input = () => screen.getByLabelText<HTMLInputElement>("Valor");

describe("AmountInput", () => {
  it("preenche como maquininha: os dígitos entram pela direita", async () => {
    render(<Harness />);
    expect(input()).toHaveAttribute("inputmode", "numeric");
    expect(input()).toHaveAttribute("placeholder", "0,00");
    await userEvent.type(input(), "45");
    expect(input()).toHaveValue("0,45");
    await userEvent.type(input(), "90");
    expect(input()).toHaveValue("45,90");
    await userEvent.type(input(), "{Backspace}");
    expect(input()).toHaveValue("4,59");
  });

  it("vírgula e letras não mudam nada", async () => {
    render(<Harness />);
    await userEvent.type(input(), "4a5,9x0");
    expect(input()).toHaveValue("45,90");
  });

  it.each([["R$ 1.234,56", "1.234,56"], ["45", "45,00"], ["45,9", "45,90"]])("colar %s vale como reais", async (text, shown) => {
    render(<Harness />);
    await userEvent.click(input());
    await userEvent.paste(text);
    expect(input()).toHaveValue(shown);
  });

  it("colar algo que não é valor não muda o que já está lá", async () => {
    render(<Harness start={500} />);
    await userEvent.click(input());
    await userEvent.paste("abc 12x");
    expect(input()).toHaveValue("5,00");
  });

  it("tocar no meio do número leva o cursor para o fim", async () => {
    render(<Harness start={12345} />);
    await userEvent.click(input());
    input().setSelectionRange(1, 1);
    await userEvent.type(input(), "6", { initialSelectionStart: 1, initialSelectionEnd: 1 });
    expect(input()).toHaveValue("1.234,56");
  });

  it("exibe o erro associado ao campo", () => {
    render(<Harness error="Informe um valor válido" />);
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(input()).toHaveAccessibleDescription("Informe um valor válido");
  });
});
