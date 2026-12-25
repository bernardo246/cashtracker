import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setChartStyle } from "./chart-style";
import { MonthStrip, type MonthStripProps } from "./MonthStrip";
import { stripWindow, type Period } from "./period";

const cur = "2027-01";
const onSelect = vi.fn();
beforeEach(() => {
  onSelect.mockReset();
  setChartStyle("fita");
});

const items = (months: string[]) =>
  months.map((month) => ({ month, incomeCents: 1000, expenseCents: 500, balanceCents: 500 }));

function renderStrip(period: Period = { month: cur }, over: Partial<MonthStripProps> = {}) {
  const w = stripWindow(period, cur);
  return render(
    <MonthStrip window={w} period={period} items={items(w.months)} show="both" size="tall" onSelect={onSelect} {...over} />,
  );
}
const strip = () => screen.getByRole("group", { name: "Escolher mês" });
const month = (name: RegExp) => within(strip()).getByRole("button", { name });

describe("MonthStrip", () => {
  it("cada mês é um botão com os valores no nome; o escolhido fica marcado", () => {
    renderStrip();
    expect(within(strip()).getAllByRole("button")).toHaveLength(12);
    expect(month(/^janeiro de 2027: entrou R\$\s10,00, saiu R\$\s5,00$/)).toHaveAttribute("aria-pressed", "true");
    expect(month(/^dezembro de 2026/)).toHaveAttribute("aria-pressed", "false");
  });

  it("em Gastos o nome traz só as saídas; em Entradas, só as entradas", () => {
    const { unmount } = renderStrip(undefined, { show: "expense" });
    expect(month(/^janeiro de 2027: saiu R\$\s5,00$/)).toBeInTheDocument();
    unmount();
    renderStrip(undefined, { show: "income" });
    expect(month(/^janeiro de 2027: entrou R\$\s10,00$/)).toBeInTheDocument();
  });

  it("tocar em um mês o escolhe", async () => {
    renderStrip();
    await userEvent.click(month(/^dezembro de 2026/));
    expect(onSelect).toHaveBeenCalledWith({ month: "2026-12" });
  });

  it("setas andam 12 meses; a de avançar fica desabilitada no bloco atual", async () => {
    const { unmount } = renderStrip();
    expect(screen.getByRole("button", { name: "12 meses seguintes" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "12 meses anteriores" }));
    expect(onSelect).toHaveBeenLastCalledWith({ month: "2026-01" });
    unmount();
    renderStrip({ month: "2026-01" });
    await userEvent.click(screen.getByRole("button", { name: "12 meses seguintes" }));
    expect(onSelect).toHaveBeenLastCalledWith({ month: "2027-01" });
  });

  it("em 'Ano todo' marca os meses do ano e as setas dizem o ano", async () => {
    renderStrip({ month: "2026-07", year: 2026 });
    expect(within(strip()).getAllByRole("button", { pressed: true })).toHaveLength(12);
    await userEvent.click(screen.getByRole("button", { name: "Ano de 2025" }));
    expect(onSelect).toHaveBeenLastCalledWith({ month: "2025-12", year: 2025 });
    expect(screen.getByRole("button", { name: "Ano de 2027" })).toBeEnabled();
  });

  it("janeiro mostra o ano quando a fita não é toda do ano corrente", () => {
    const { unmount } = renderStrip();
    expect(screen.getByText("jan 27")).toBeInTheDocument();
    unmount();
    const past = renderStrip({ month: "2026-07", year: 2026 });
    expect(screen.getByText("jan 26")).toBeInTheDocument();
    past.unmount();
    // dezembro: a fita é janeiro a dezembro do ano corrente
    const w = stripWindow({ month: "2026-12" }, "2026-12");
    render(<MonthStrip window={w} period={{ month: "2026-12" }} items={[]} show="both" size="tall" onSelect={onSelect} />);
    expect(screen.getByText("jan")).toBeInTheDocument();
  });

  it("sem dados (carregando, ou resposta de outra janela) mostra os meses sem inventar valores", () => {
    const { unmount } = renderStrip(undefined, { items: undefined });
    expect(within(strip()).getAllByRole("button")).toHaveLength(12);
    expect(month(/^janeiro de 2027$/)).toBeInTheDocument();
    unmount();
    renderStrip(undefined, { items: items(["2025-01", "2025-02"]) });
    expect(month(/^janeiro de 2027$/)).toBeInTheDocument();
  });
});

describe("MonthStrip nos outros estilos", () => {
  const line = () => document.querySelector("[data-chart-line]");
  const legend = () => screen.queryByTestId("chart-legend");

  it("a fita não tem linha, grade nem legenda", () => {
    renderStrip();
    expect(line()).not.toBeInTheDocument();
    expect(legend()).not.toBeInTheDocument();
  });

  it.each(["linha", "classico"] as const)("%s: linha da diferença, legenda, e o mês continua sendo um botão", async (style) => {
    setChartStyle(style);
    renderStrip();
    expect(line()).toBeInTheDocument();
    expect(document.querySelectorAll("[data-chart-dot]")).toHaveLength(12);
    expect(legend()).toHaveTextContent("EntrouSaiuDiferença");
    expect(month(/^janeiro de 2027: entrou R\$\s10,00, saiu R\$\s5,00, diferença R\$\s5,00$/)).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(month(/^dezembro de 2026/));
    expect(onSelect).toHaveBeenCalledWith({ month: "2026-12" });
    await userEvent.click(screen.getByRole("button", { name: "12 meses anteriores" }));
    expect(onSelect).toHaveBeenLastCalledWith({ month: "2026-01" });
  });

  it("linha reta em 'Barras e linha', curva no Clássico", () => {
    const w = stripWindow({ month: cur }, cur);
    const varied = w.months.map((m, i) => ({ month: m, incomeCents: 1000 + (i % 3) * 700, expenseCents: 500, balanceCents: 500 + (i % 3) * 700 }));
    setChartStyle("linha");
    const { unmount } = renderStrip(undefined, { items: varied });
    expect(line()!.getAttribute("d")).toMatch(/L/);
    expect(line()!.getAttribute("d")).not.toMatch(/C/);
    unmount();
    setChartStyle("classico");
    renderStrip(undefined, { items: varied });
    expect(line()!.getAttribute("d")).toMatch(/C/);
  });

  it("Clássico alto tem os valores na lateral e a caixa com os números; baixo, não", () => {
    setChartStyle("classico");
    const { unmount } = renderStrip();
    const axis = screen.getByTestId("chart-axis");
    expect(axis.textContent.replace(/\s/g, " ")).toBe("R$ 10,00R$ 7,50R$ 5,00R$ 2,50R$ 0,00");
    expect(axis).toHaveAttribute("aria-hidden", "true");
    expect(document.querySelectorAll("[data-chart-tooltip]")).toHaveLength(12);
    unmount();
    renderStrip(undefined, { size: "short" });
    expect(screen.queryByTestId("chart-axis")).not.toBeInTheDocument();
    expect(document.querySelectorAll("[data-chart-tooltip]")).toHaveLength(0);
  });

  it("Gastos e Entradas continuam com a fita, seja qual for o estilo", () => {
    setChartStyle("classico");
    renderStrip(undefined, { show: "expense" });
    expect(line()).not.toBeInTheDocument();
    expect(month(/^janeiro de 2027: saiu R\$\s5,00$/)).toBeInTheDocument();
  });

  it("carregando: meses sem valores e nenhuma linha inventada", () => {
    setChartStyle("linha");
    renderStrip(undefined, { items: undefined });
    expect(line()).not.toBeInTheDocument();
    expect(document.querySelectorAll("[data-chart-dot]")).toHaveLength(0);
    expect(month(/^janeiro de 2027$/)).toBeInTheDocument();
  });
});
