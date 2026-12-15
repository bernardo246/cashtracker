import type { AiCategory, TransactionType } from "@cash/shared";

/** IA da importação: cada método faz UMA tentativa sobre UM bloco (≤ 100 itens). Quem retenta é o callWithRetry. */
export interface ImportAi {
  categorize(
    input: { categories: AiCategory[]; rows: { i: number; description: string; type: TransactionType }[] },
    signal: AbortSignal,
  ): Promise<{ i: number; c: string }[]>;
  extract(
    input: { lines: { i: number; text: string }[] },
    signal: AbortSignal,
  ): Promise<{ i: number; date: string; description: string; amount: string }[]>;
}

export type AiErrorKind = "network" | "timeout" | "http" | "invalid-response";

/** Falha de uma tentativa. A mensagem nunca carrega o corpo da resposta do provedor (S7). */
export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    readonly retryable: boolean,
    readonly status?: number,
    readonly retryAfterMs?: number,
  ) {
    super(kind);
    this.name = "AiError";
  }
}
