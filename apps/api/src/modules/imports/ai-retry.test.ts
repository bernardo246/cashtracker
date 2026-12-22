import { describe, expect, it } from "vitest";
import { AiError } from "./ai.js";
import { callWithRetry, createAiBudget, mapChunks, type RetryClock } from "./ai-retry.js";

function fakeClock() {
  let t = 0;
  const sleeps: number[] = [];
  const clock: RetryClock = {
    now: () => t,
    sleep: (ms) => { sleeps.push(ms); t += ms; return Promise.resolve(); },
    random: () => 0.5, // jitter neutro
  };
  return { clock, sleeps, advance: (ms: number) => { t += ms; } };
}
const retryable = () => new AiError("http", true, 429);

describe("callWithRetry", () => {
  it("falha retryable duas vezes e passa na 3ª: devolve o valor com attempts=3 e esperas de ~1s e ~2s", async () => {
    const { clock, sleeps } = fakeClock();
    let n = 0;
    const r = await callWithRetry(() => (++n < 3 ? Promise.reject(retryable()) : Promise.resolve("ok")), createAiBudget(clock), clock);
    expect(r).toEqual({ ok: true, value: "ok", attempts: 3 });
    expect(sleeps).toEqual([1000, 2000]);
  });

  it("3 falhas retryable: ok=false com attempts=3", async () => {
    const { clock } = fakeClock();
    const r = await callWithRetry(() => Promise.reject(retryable()), createAiBudget(clock), clock);
    expect(r).toEqual({ ok: false, attempts: 3, kind: "http" });
  });

  it("erro não retryable (401): 1 tentativa só", async () => {
    const { clock, sleeps } = fakeClock();
    const r = await callWithRetry(() => Promise.reject(new AiError("http", false, 401)), createAiBudget(clock), clock);
    expect(r).toEqual({ ok: false, attempts: 1, kind: "http" });
    expect(sleeps).toEqual([]);
  });

  it("erro que não é AiError encerra na hora", async () => {
    const { clock } = fakeClock();
    const r = await callWithRetry(() => Promise.reject(new Error("bug")), createAiBudget(clock), clock);
    expect(r.attempts).toBe(1);
  });

  it("Retry-After de 10s é limitado a 5s", async () => {
    const { clock, sleeps } = fakeClock();
    let n = 0;
    await callWithRetry(
      () => (++n < 2 ? Promise.reject(new AiError("http", true, 429, 10_000)) : Promise.resolve(1)), createAiBudget(clock), clock);
    expect(sleeps).toEqual([5000]);
  });

  it("S6: orçamento esgotado interrompe as tentativas e manda as linhas pendentes para o fallback", async () => {
    const { clock, advance } = fakeClock();
    const budget = createAiBudget(clock);
    let calls = 0;
    const r = await callWithRetry(() => { calls++; advance(44_000); return Promise.reject(retryable()); }, budget, clock);
    expect(r.ok).toBe(false);
    expect(calls).toBe(1);
    expect(budget.remainingMs()).toBeLessThan(2000);
  });

  it("passa a cada tentativa um AbortSignal", async () => {
    const { clock } = fakeClock();
    let seen: unknown;
    await callWithRetry((signal) => { seen = signal; return Promise.resolve(1); }, createAiBudget(clock), clock);
    expect(seen).toBeInstanceOf(AbortSignal);
  });
});

describe("mapChunks", () => {
  it("mapChunks nunca roda mais de 2 blocos ao mesmo tempo e mantém a ordem", async () => {
    let running = 0;
    let peak = 0;
    const out = await mapChunks([[1], [2], [3], [4], [5]], 2, async (c, idx) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return `${idx}:${c[0]}`;
    });
    expect(out).toEqual(["0:1", "1:2", "2:3", "3:4", "4:5"]);
    expect(peak).toBe(2);
  });
});
