import { shiftDay, todaySaoPaulo } from "@cash/shared";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DateChips } from "./DateChips";

const today = todaySaoPaulo();
const yesterday = shiftDay(today, -1);
const other = `${Number(today.slice(0, 4)) - 1}-10-01`;
const onChange = vi.fn();
beforeEach(() => onChange.mockReset());

describe("DateChips", () => {
  it("Hoje e Ontem", async () => {
    render(<DateChips value={today} onChange={onChange} />);
    expect(screen.getByRole("group", { name: "Data" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hoje" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Ontem" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Outro dia")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ontem" }));
    expect(onChange).toHaveBeenCalledWith(yesterday);
  });

  it("Outro dia abre o calendário do aparelho e aceita a data", async () => {
    render(<DateChips value={today} onChange={onChange} />);
    const input = screen.getByLabelText<HTMLInputElement>("Escolher data");
    expect(input).toHaveAttribute("type", "date");
    const showPicker = vi.fn();
    input.showPicker = showPicker;
    await userEvent.click(input);
    expect(showPicker).toHaveBeenCalled();
    fireEvent.change(input, { target: { value: other } });
    expect(onChange).toHaveBeenCalledWith(other);
  });

  it("sem suporte a showPicker (ou se ele falhar) não quebra", async () => {
    render(<DateChips value={today} onChange={onChange} />);
    const input = screen.getByLabelText<HTMLInputElement>("Escolher data");
    input.showPicker = () => { throw new Error("NotAllowedError"); };
    await userEvent.click(input);
    expect(input).toBeInTheDocument();
  });

  it("outra data escolhida aparece por extenso, marcada", () => {
    render(<DateChips value={other} onChange={onChange} />);
    expect(screen.getByText(`1 de outubro de ${other.slice(0, 4)}`)).toBeInTheDocument();
    expect(screen.queryByText("Outro dia")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Escolher data")).toHaveValue(other);
    expect(screen.getByRole("button", { name: "Hoje" })).toHaveAttribute("aria-pressed", "false");
  });

  it("limpar o campo de data não apaga a data escolhida", () => {
    render(<DateChips value={other} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Escolher data"), { target: { value: "" } });
    expect(onChange).not.toHaveBeenCalled();
  });
});
