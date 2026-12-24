import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetMocks, sessionMock, sessionValue } from "@/features/auth/test-utils";
import { TransactionSheetProvider, useTransactionSheet } from "./TransactionSheetProvider";

let pathname = "/gastos";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/lib/session", () => ({ useSession: () => sessionValue() }));

function Opener() {
  const { open } = useTransactionSheet();
  return <button onClick={() => open()}>abrir</button>;
}
const renderAt = (path: string) => {
  pathname = path;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TransactionSheetProvider><Opener /></TransactionSheetProvider>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  resetMocks();
  sessionMock.request.mockResolvedValue([]);
});

describe("TransactionSheetProvider", () => {
  it("aberto em Entradas, o novo lançamento já vem como Entrada", async () => {
    renderAt("/entradas");
    await userEvent.click(screen.getByRole("button", { name: "abrir" }));
    expect(screen.getByRole("button", { name: "Entrada" })).toHaveAttribute("aria-pressed", "true");
  });
  it("nas outras telas vem como Saída", async () => {
    renderAt("/gastos");
    await userEvent.click(screen.getByRole("button", { name: "abrir" }));
    expect(screen.getByRole("button", { name: "Saída" })).toHaveAttribute("aria-pressed", "true");
  });
});
