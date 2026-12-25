import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHART_STYLE_KEY, setChartStyle, useChartStyle } from "./chart-style";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("useChartStyle", () => {
  it("sem escolha, ou com valor desconhecido, é a fita", () => {
    expect(renderHook(() => useChartStyle()).result.current).toBe("fita");
    localStorage.setItem(CHART_STYLE_KEY, "pizza");
    expect(renderHook(() => useChartStyle()).result.current).toBe("fita");
  });

  it("a escolha vale na hora para todas as telas abertas e fica guardada no aparelho", () => {
    const a = renderHook(() => useChartStyle());
    const b = renderHook(() => useChartStyle());
    act(() => setChartStyle("classico"));
    expect([a.result.current, b.result.current]).toEqual(["classico", "classico"]);
    expect(localStorage.getItem(CHART_STYLE_KEY)).toBe("classico");
    expect(renderHook(() => useChartStyle()).result.current).toBe("classico");
  });

  it("segue a troca feita em outra aba", () => {
    const { result } = renderHook(() => useChartStyle());
    act(() => {
      localStorage.setItem(CHART_STYLE_KEY, "linha");
      window.dispatchEvent(new StorageEvent("storage", { key: CHART_STYLE_KEY }));
    });
    expect(result.current).toBe("linha");
  });

  it("navegador que bloqueia o armazenamento: a troca vale até fechar o app, sem erro", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("SecurityError"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    const { result } = renderHook(() => useChartStyle());
    expect(result.current).toBe("fita");
    act(() => setChartStyle("linha"));
    expect(result.current).toBe("linha");
    act(() => setChartStyle("fita"));
  });
});
