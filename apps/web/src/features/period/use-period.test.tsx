import { currentMonthSaoPaulo, shiftMonth } from "@cash/shared";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetMocks } from "@/features/auth/test-utils";
import { usePeriod } from "./use-period";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace }),
  usePathname: () => "/lancamentos",
  useSearchParams: () => nav.params,
}));

const current = currentMonthSaoPaulo();
const old = shiftMonth(current, -14);
beforeEach(resetMocks);

describe("usePeriod", () => {
  it("sem parâmetro é o mês atual", () => {
    const { result } = renderHook(() => usePeriod());
    expect(result.current.period).toEqual({ month: current });
    expect(result.current.window.until).toBe(current);
  });

  it("lê o mês da URL e abre a janela dele", () => {
    nav.params = new URLSearchParams({ mes: old });
    const { result } = renderHook(() => usePeriod());
    expect(result.current.period).toEqual({ month: old });
    expect(result.current.window.months).toContain(old);
  });

  it("ignora o ano, a não ser que a tela aceite 'Ano todo'", () => {
    nav.params = new URLSearchParams({ mes: old, ano: old.slice(0, 4) });
    expect(renderHook(() => usePeriod()).result.current.period).toEqual({ month: old });
    expect(renderHook(() => usePeriod({ allowYear: true })).result.current.period).toEqual({ month: old, year: Number(old.slice(0, 4)) });
  });

  it("trocar o período mantém os outros filtros e não rola a página", () => {
    nav.params = new URLSearchParams("tipo=saida&categoria=abc&ano=2025");
    const { result } = renderHook(() => usePeriod());
    result.current.setPeriod({ month: "2026-03" });
    expect(nav.replace).toHaveBeenCalledWith("/lancamentos?tipo=saida&categoria=abc&mes=2026-03", { scroll: false });
    result.current.setPeriod({ month: "2026-03", year: 2026 });
    expect(nav.replace).toHaveBeenLastCalledWith("/lancamentos?tipo=saida&categoria=abc&ano=2026&mes=2026-03", { scroll: false });
  });
});
