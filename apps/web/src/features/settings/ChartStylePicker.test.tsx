import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { CHART_STYLE_KEY, setChartStyle } from "@/features/period/chart-style";
import { ChartStylePicker } from "./ChartStylePicker";

beforeEach(() => setChartStyle("fita"));

describe("ChartStylePicker", () => {
  it("mostra os três estilos com o atual marcado, e diz onde a escolha vale", () => {
    render(<ChartStylePicker />);
    const section = within(screen.getByRole("region", { name: "Estilo dos gráficos" }));
    expect(section.getAllByRole("button").map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Fita", "true"], ["Barras e linha", "false"], ["Clássico", "false"],
    ]);
    expect(section.getByText("Muda a Visão geral e os Lançamentos, só neste aparelho.")).toBeInTheDocument();
  });

  it("tocar em um estilo já o aplica e guarda", async () => {
    render(<ChartStylePicker />);
    await userEvent.click(screen.getByRole("button", { name: "Clássico" }));
    expect(screen.getByRole("button", { name: "Clássico" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Fita" })).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem(CHART_STYLE_KEY)).toBe("classico");
  });
});
