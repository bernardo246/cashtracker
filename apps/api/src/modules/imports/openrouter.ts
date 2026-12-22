import { buildAiRequestBody, CATEGORIZE_SYSTEM_PROMPT, EXTRACT_SYSTEM_PROMPT } from "@cash/shared";
import { z } from "zod";
import type { Env } from "../../config/env.js";
import { AiError, type ImportAi } from "./ai.js";

// S10: destino fixo no código, nunca vindo de configuração ou do usuário.
export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MAX_RESPONSE_CHARS = 64 * 1024; // S1: resposta maior é descartada antes do JSON.parse
const RETRYABLE_STATUS = new Set([408, 409, 425, 429]);

type OpenRouterEnv = Pick<
  Env, "OPENROUTER_API_KEY" | "OPENROUTER_MODEL" | "OPENROUTER_FALLBACK_MODEL" | "OPENROUTER_ALLOW_DATA_COLLECTION" | "AI_DEBUG_LOG_PAYLOAD"
>;
type DebugLog = { info(obj: unknown, msg: string): void };

const categorizeSchema = z.strictObject({ results: z.array(z.strictObject({ i: z.number().int().min(0), c: z.string().max(20) })) });
const extractSchema = z.strictObject({
  results: z.array(z.strictObject({
    i: z.number().int().min(0), date: z.string().max(10), description: z.string().max(500), amount: z.string().max(40),
  })),
});

function retryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(header);
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now());
}

const stripFences = (s: string) => s.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
const isAbort = (err: unknown) => ["AbortError", "TimeoutError"].includes((err as { name?: string })?.name ?? "");

/** Cliente do OpenRouter: UMA tentativa por chamada (quem retenta é o callWithRetry). Nada do provedor vai para a mensagem de erro (S7). */
export function createOpenRouterAi(env: OpenRouterEnv, fetchFn: typeof fetch, log?: DebugLog): ImportAi {
  const models = { primary: env.OPENROUTER_MODEL, fallback: env.OPENROUTER_FALLBACK_MODEL };

  async function call<T>(system: string, data: unknown, schema: z.ZodType<{ results: T[] }>, signal: AbortSignal): Promise<T[]> {
    const body = buildAiRequestBody(models, system, data, { allowDataCollection: env.OPENROUTER_ALLOW_DATA_COLLECTION });
    if (env.AI_DEBUG_LOG_PAYLOAD) log?.info({ body }, "ia: pedido");
    let text: string;
    try {
      const res = await fetchFn(OPENROUTER_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY ?? ""}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      if (!res.ok) {
        const retryable = RETRYABLE_STATUS.has(res.status) || res.status >= 500;
        throw new AiError("http", retryable, res.status, retryable ? retryAfterMs(res.headers.get("Retry-After")) : undefined);
      }
      text = await res.text();
    } catch (err) {
      if (err instanceof AiError) throw err;
      throw new AiError(isAbort(err) ? "timeout" : "network", true);
    }
    if (text.length > MAX_RESPONSE_CHARS) throw new AiError("invalid-response", true);
    try {
      const outer = JSON.parse(text) as { choices?: { message?: { content?: unknown } }[] };
      const content = outer.choices?.[0]?.message?.content;
      if (typeof content !== "string") throw new Error("sem conteúdo");
      if (env.AI_DEBUG_LOG_PAYLOAD) log?.info({ content }, "ia: resposta");
      return schema.parse(JSON.parse(stripFences(content))).results;
    } catch {
      throw new AiError("invalid-response", true);
    }
  }

  return {
    categorize: (input, signal) => call(CATEGORIZE_SYSTEM_PROMPT, input, categorizeSchema, signal),
    extract: (input, signal) => call(EXTRACT_SYSTEM_PROMPT, input, extractSchema, signal),
  };
}
