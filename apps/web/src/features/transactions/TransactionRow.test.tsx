import { shiftDay, todaySaoPaulo, type TransactionDto } from "@cash/shared";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { signed, TransactionRow } from "./TransactionRow";

const tx = (over: Partial<TransactionDto> = {}): TransactionDto => ({
  id: "1", type: "expense", amountCents: 4590, occurredOn: "2026-10-19", description: "Pizza",
  category: { id: "c", name: "Delivery", icon: "Bike", color: "#FB923C" }, ...over,
});
function row(over: Partial<TransactionDto> = {}, detail: "category" | "date" = "category", onSelect = vi.fn()) {
  const { unmount } = render(<ul><TransactionRow transaction={tx(over)} onSelect={onSelect} detail={detail} /></ul>);
  return { el: screen.getByRole("listitem"), unmount };
}

describe("TransactionRow", () => {
  it("o título é a descrição e o detalhe é a categoria", () => {
    const { el } = row();
    expect(within(el).getByText("Pizza")).toBeInTheDocument();
    expect(within(el).getByText("Delivery")).toBeInTheDocument();
  });

  it("sem descrição, o título é a categoria, sem repetir", () => {
    const { el } = row({ description: null });
    expect(within(el).getAllByText("Delivery")).toHaveLength(1);
  });

  it("detalhe em data: Hoje, Ontem, dia e mês, e o ano quando não é o corrente", () => {
    const today = todaySaoPaulo();
    const cases: [string, string | RegExp][] = [
      [today, "Hoje"],
      [shiftDay(today, -1), "Ontem"],
      [`${Number(today.slice(0, 4)) - 1}-03-19`, `19 de março de ${Number(today.slice(0, 4)) - 1}`],
    ];
    for (const [occurredOn, text] of cases) {
      const { el, unmount } = row({ occurredOn }, "date");
      expect(within(el).getByText(text)).toBeInTheDocument();
      unmount();
    }
  });

  it("saída tem − em cor neutra; entrada tem + em verde; o tipo é lido em voz", () => {
    const out = row();
    const amount = out.el.querySelector("[data-amount]")!;
    expect(amount.textContent).toMatch(/^Saída−R\$\s45,90$/);
    expect(amount).toHaveClass("text-text-primary");
    out.unmount();
    const inc = row({ type: "income", amountCents: 1000 });
    expect(inc.el.querySelector("[data-amount]")!.textContent).toMatch(/^Entrada\+R\$\s10,00$/);
    expect(inc.el.querySelector("[data-amount]")).toHaveClass("text-success");
  });

  it("tocar chama onSelect com o lançamento", async () => {
    const onSelect = vi.fn();
    const { el } = row({}, "category", onSelect);
    await userEvent.click(within(el).getByRole("button"));
    expect(onSelect).toHaveBeenCalledWith(tx());
  });
});

describe("signed", () => {
  it("sinal colado ao valor; zero sem sinal", () => {
    expect(signed(4590)).toMatch(/^\+R\$\s45,90$/);
    expect(signed(-4590)).toMatch(/^−R\$\s45,90$/);
    expect(signed(0)).toMatch(/^R\$\s0,00$/);
  });
});
