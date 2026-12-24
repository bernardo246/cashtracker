import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import { AuthHero } from "./AuthHero";

vi.mock("./LoginForm", () => ({ LoginForm: () => null }));

describe("AuthHero", () => {
  it("mostra a marca, o título e o subtítulo", () => {
    render(<AuthHero title="Crie sua conta" subtitle="Comece em poucos minutos." />);
    expect(screen.getByText("Cash Tracker")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Crie sua conta" })).toBeInTheDocument();
    expect(screen.getByText("Comece em poucos minutos.")).toBeInTheDocument();
    expect(screen.queryByText("CONTROLE FINANCEIRO")).not.toBeInTheDocument();
  });

  it("o login não tem subtítulo", () => {
    render(<LoginPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Entre na sua conta" })).toBeInTheDocument();
    expect(screen.queryByText(/Acompanhe suas entradas/)).not.toBeInTheDocument();
  });
});
