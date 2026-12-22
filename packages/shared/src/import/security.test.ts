import { describe, expect, it } from "vitest";
import { parseStatementAmount } from "./amount.js";
import { bestOf3 } from "./fixtures/timing.js";
import { redactPersonalData } from "./redact.js";
import { sourceKey } from "./source-key.js";
import { sanitizeText } from "./text.js";

const HOSTILE = ["9.".repeat(5000), "1".repeat(10000), "*".repeat(10000), "PIX ".repeat(2500), "9,".repeat(5000)];

describe("S6", () => {
  it.each([
    ["sourceKey", sourceKey],
    ["redactPersonalData", redactPersonalData],
    ["parseStatementAmount", parseStatementAmount],
    ["sanitizeText", sanitizeText],
  ] as const)("S6: %s processa 10.000 caracteres hostis em menos de 50 ms", (_n, fn) => {
    for (const input of HOSTILE) {
      expect(bestOf3(() => fn(input))).toBeLessThan(50);
    }
  });
});
