import type { AiCategory, TransactionType } from "@cash/shared";
import type { ImportAi } from "../../src/modules/imports/ai.js";
import type { RetryClock } from "../../src/modules/imports/ai-retry.js";

export type CategorizeInput = { categories: AiCategory[]; rows: { i: number; description: string; type: TransactionType }[] };
export type ExtractInput = { lines: { i: number; text: string }[] };

/** IA falsa: cada handler recebe o input e o número da chamada; devolve a resposta ou lança um erro. */
export function fakeImportAi(handlers: {
  categorize?: (input: CategorizeInput, call: number) => unknown;
  extract?: (input: ExtractInput, call: number) => unknown;
} = {}) {
  const calls = { categorize: [] as CategorizeInput[], extract: [] as ExtractInput[] };
  type Categorized = Awaited<ReturnType<ImportAi["categorize"]>>;
  type Extracted = Awaited<ReturnType<ImportAi["extract"]>>;
  const ai: ImportAi = {
    // async: um throw do handler vira rejeição, como uma falha real da IA
    categorize: async (input) => {
      calls.categorize.push(input);
      const out: unknown = await Promise.resolve().then(() => handlers.categorize?.(input, calls.categorize.length) ?? []);
      return out as Categorized;
    },
    extract: async (input) => {
      calls.extract.push(input);
      const out: unknown = await Promise.resolve().then(() => handlers.extract?.(input, calls.extract.length) ?? []);
      return out as Extracted;
    },
  };
  return { ai, calls };
}

/** Relógio que não espera de verdade. */
export const instantClock: RetryClock = { now: () => Date.now(), sleep: () => Promise.resolve(), random: () => 0.5 };

/** Ref ("c1"...) de uma categoria pelo nome e tipo, dentro do input enviado à IA. */
export const refOf = (input: CategorizeInput, name: string, type: TransactionType) =>
  input.categories.find((c) => c.name === name && c.type === type)!.ref;
