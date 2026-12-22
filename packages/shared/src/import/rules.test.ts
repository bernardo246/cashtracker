import { expect, it } from "vitest";
import { matchRule } from "./rules.js";

it("regras fixas por palavra inteira e tipo", () => {
  expect(matchRule("IFOOD *PIZZARIA", "expense")).toBe("Delivery");
  expect(matchRule("IFOODX", "expense")).toBeNull();
  expect(matchRule("FOLHA PAGTO EMPRESA", "income")).toBe("Salário");
  expect(matchRule("UBER *TRIP", "expense")).toBe("Transporte");
  expect(matchRule("IFOOD *PIZZARIA", "income")).toBeNull();
});
