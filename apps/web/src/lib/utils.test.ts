import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("a última classe do mesmo grupo vence", () => {
    expect(cn("text-sm", "text-lg")).toBe("text-lg");
    expect(cn("text-success", "text-danger")).toBe("text-danger");
    expect(cn("h-13 px-6", false, "h-auto min-h-13")).toBe("px-6 h-auto min-h-13");
  });
  it("tamanho e cor de texto convivem", () => {
    expect(cn("num text-lg", "text-danger")).toBe("num text-lg text-danger");
  });
});
