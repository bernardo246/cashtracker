import {
  AI_CHUNK_SIZE, buildCategorizePayload, chunk, isTransferLike, matchRule, sourceKey,
  type ImportSuggestInput, type ImportSuggestion, type ImportSuggestResponse, type SuggestionSource, type TransactionType,
} from "@cash/shared";
import { and, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import { z } from "zod";
import type { Db } from "../../db/client.js";
import { categories, transactions, users } from "../../db/schema.js";
import type { ImportAi } from "./ai.js";
import { AI_CONCURRENCY, callWithRetry, createAiBudget, mapChunks, realClock, type RetryClock } from "./ai-retry.js";
import { markDuplicates } from "./duplicates.js";

// Cada item da resposta da IA é validado de novo aqui (S1): campo extra invalida o item.
const categorizeItem = z.strictObject({ i: z.number().int().min(0), c: z.string() });

type ActiveCategory = { id: string; name: string; type: TransactionType; isFallback: boolean };

export interface ImportServiceOptions {
  now?: () => Date;
  clock?: RetryClock;
  log?: Pick<FastifyBaseLogger, "warn">;
}

export function createImportService(db: Db, ai: ImportAi | null, opts: ImportServiceOptions = {}) {
  const clock = opts.clock ?? realClock;

  async function activeCategories(userId: string): Promise<ActiveCategory[]> {
    return db
      .select({ id: categories.id, name: categories.name, type: categories.type, isFallback: categories.isFallback })
      .from(categories)
      .where(and(eq(categories.userId, userId), isNull(categories.archivedAt)));
  }

  /** Categoria do lançamento mais recente com a mesma chave e tipo, numa categoria ativa (spec §5, §13.9). */
  async function historyByKey(userId: string, keys: string[]): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    if (!keys.length) return found;
    const rows = await db
      .selectDistinctOn([transactions.type, transactions.sourceKey], {
        type: transactions.type, sourceKey: transactions.sourceKey, categoryId: transactions.categoryId,
      })
      .from(transactions)
      .innerJoin(categories, and(eq(categories.id, transactions.categoryId), isNull(categories.archivedAt)))
      .where(and(eq(transactions.userId, userId), inArray(transactions.sourceKey, keys)))
      .orderBy(transactions.type, transactions.sourceKey, desc(transactions.occurredOn), desc(transactions.createdAt));
    for (const r of rows) found.set(`${r.type}|${r.sourceKey}`, r.categoryId);
    return found;
  }

  return {
    async suggest(userId: string, input: ImportSuggestInput): Promise<ImportSuggestResponse> {
      const rows = input.rows;
      const keys = rows.map((r) => sourceKey(r.description));
      const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
      const cats = await activeCategories(userId);
      const catById = new Map(cats.map((c) => [c.id, c]));
      const fallback = (type: TransactionType) => {
        const f = cats.find((c) => c.isFallback && c.type === type);
        if (!f) throw new Error("categoria Outros ausente");
        return f.id;
      };

      const picked: ({ categoryId: string; source: SuggestionSource } | null)[] = rows.map(() => null);

      // 1. histórico
      const history = await historyByKey(userId, [...new Set(keys.filter(Boolean))]);
      rows.forEach((r, i) => {
        const id = keys[i] ? history.get(`${r.type}|${keys[i]}`) : undefined;
        if (id) picked[i] = { categoryId: id, source: "historico" };
      });

      // 2. regras fixas (só se a categoria padrão ainda existir ativa)
      rows.forEach((r, i) => {
        if (picked[i]) return;
        const name = matchRule(r.description, r.type);
        const cat = name ? cats.find((c) => c.type === r.type && c.name.toLowerCase() === name.toLowerCase()) : undefined;
        if (cat) picked[i] = { categoryId: cat.id, source: "regra" };
      });

      // 3. IA, em blocos, com retentativas e orçamento por requisição
      let aiFailed = false;
      const pending = rows.map((_, i) => i).filter((i) => !picked[i]);
      if (ai && pending.length) {
        const budget = createAiBudget(clock);
        const payloadCats = cats.map((c) => ({ id: c.id, name: c.name, type: c.type }));
        await mapChunks(chunk(pending, AI_CHUNK_SIZE), AI_CONCURRENCY, async (idxs) => {
          const { data, refToId } = buildCategorizePayload(idxs.map((i) => rows[i]!), payloadCats);
          const result = await callWithRetry((signal) => ai.categorize(data, signal), budget, clock);
          if (!result.ok) {
            aiFailed = true;
            opts.log?.warn({ attempts: result.attempts, kind: result.kind, lines: idxs.length }, "ia: bloco falhou");
            return;
          }
          const seen = new Set<number>();
          for (const raw of result.value) {
            const item = categorizeItem.safeParse(raw);
            if (!item.success || item.data.i >= idxs.length || seen.has(item.data.i)) continue;
            seen.add(item.data.i);
            const rowIndex = idxs[item.data.i]!;
            const id = refToId.get(item.data.c);
            if (id && catById.get(id)?.type === rows[rowIndex]!.type) picked[rowIndex] = { categoryId: id, source: "ia" };
          }
        });
      }

      // duplicados: existentes no intervalo de datas do arquivo ou com algum FITID do arquivo
      const dates = rows.map((r) => r.occurredOn).sort();
      const fitids = [...new Set(rows.map((r) => r.externalId).filter((x): x is string => x !== null))];
      const existing = await db
        .select({
          id: transactions.id, occurredOn: transactions.occurredOn, amountCents: transactions.amountCents,
          type: transactions.type, sourceKey: transactions.sourceKey, externalId: transactions.externalId,
        })
        .from(transactions)
        .where(and(
          eq(transactions.userId, userId),
          or(
            and(gte(transactions.occurredOn, dates[0]!), lte(transactions.occurredOn, dates[dates.length - 1]!)),
            fitids.length ? inArray(transactions.externalId, fitids) : undefined,
          ),
        ));
      const duplicate = markDuplicates(rows.map((r, i) => ({ ...r, sourceKey: keys[i]! })), existing);

      const out: ImportSuggestion[] = rows.map((r, i) => ({
        index: i,
        categoryId: picked[i]?.categoryId ?? fallback(r.type),
        source: picked[i]?.source ?? "padrao",
        duplicate: duplicate[i]!,
        transfer: isTransferLike(r.description, user?.name ?? ""),
      }));
      return { rows: out, aiFailed };
    },
  };
}

export type ImportService = ReturnType<typeof createImportService>;
