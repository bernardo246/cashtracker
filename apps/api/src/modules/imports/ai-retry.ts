import { AiError, type AiErrorKind } from "./ai.js";

export const AI_MAX_ATTEMPTS = 3; // a original + 2 novas (decisão do usuário, 2026-12-09)
export const AI_ATTEMPT_TIMEOUT_MS = 20_000;
// Soma de todos os blocos e tentativas de UMA requisição à nossa API. Fica abaixo do tempo-limite do
// proxy da Vercel para rewrites externos (120 s em todos os planos — vercel.com/docs/limits, conferido em 2026-12-20).
export const AI_REQUEST_BUDGET_MS = 45_000;
export const AI_CONCURRENCY = 2;
const MIN_ATTEMPT_MS = 2_000;
const BACKOFF_MS = [1_000, 2_000];
const MAX_RETRY_AFTER_MS = 5_000;
const JITTER = 0.2;

export interface RetryClock {
  now(): number;
  sleep(ms: number): Promise<void>;
  random(): number;
}

export const realClock: RetryClock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  random: () => Math.random(),
};

export function createAiBudget(clock: RetryClock, totalMs = AI_REQUEST_BUDGET_MS): { remainingMs(): number } {
  const start = clock.now();
  return { remainingMs: () => totalMs - (clock.now() - start) };
}

export type RetryResult<T> = { ok: true; value: T; attempts: number } | { ok: false; attempts: number; kind: AiErrorKind };

/** Até 3 tentativas com espera de ~1s e ~2s (±20%), respeitando Retry-After (teto 5s) e o orçamento da requisição. */
export async function callWithRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  budget: { remainingMs(): number },
  clock: RetryClock,
): Promise<RetryResult<T>> {
  let attempts = 0;
  let kind: AiErrorKind = "timeout";
  while (attempts < AI_MAX_ATTEMPTS) {
    const remaining = budget.remainingMs();
    if (remaining < MIN_ATTEMPT_MS) break;
    attempts += 1;
    try {
      return { ok: true, value: await fn(AbortSignal.timeout(Math.min(AI_ATTEMPT_TIMEOUT_MS, remaining))), attempts };
    } catch (err) {
      if (!(err instanceof AiError) || !err.retryable) {
        return { ok: false, attempts, kind: err instanceof AiError ? err.kind : "invalid-response" };
      }
      kind = err.kind;
      if (attempts >= AI_MAX_ATTEMPTS) break;
      const base = BACKOFF_MS[attempts - 1] ?? BACKOFF_MS[BACKOFF_MS.length - 1]!;
      const wait = err.retryAfterMs !== undefined
        ? Math.min(err.retryAfterMs, MAX_RETRY_AFTER_MS)
        : Math.round(base * (1 - JITTER + 2 * JITTER * clock.random()));
      if (wait + MIN_ATTEMPT_MS > budget.remainingMs()) break;
      await clock.sleep(wait);
    }
  }
  return { ok: false, attempts, kind };
}

/** Executa `fn` por bloco com no máximo `limit` em paralelo; o resultado sai na ordem dos blocos. */
export async function mapChunks<I, O>(chunks: I[][], limit: number, fn: (chunk: I[], idx: number) => Promise<O>): Promise<O[]> {
  const out = new Array<O>(chunks.length);
  let next = 0;
  const worker = async () => {
    while (next < chunks.length) {
      const idx = next++;
      out[idx] = await fn(chunks[idx]!, idx);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, chunks.length) }, worker));
  return out;
}
