import {
  AI_CHUNK_SIZE, AMOUNT_TOKEN, buildCategorizePayload, buildExtractPayload, chunk, isTransferLike, matchRule, normalizeText,
  parseStatementAmount, redactPersonalData, resolveDayMonth, sanitizeText, sourceKey,
  type ImportCommitInput, type ImportPdfExtractInput, type ParsedRow, type ImportCommitResponse, type ImportDto, type ImportSuggestInput, type ImportSuggestion, type ImportSuggestResponse, type SuggestionSource, type TransactionType,
} from "@cash/shared";
import { and, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import { z } from "zod";
import type { Db } from "../../db/client.js";
import { categories, imports, transactions, users } from "../../db/schema.js";
import { notFound } from "../../http/errors.js";
import { FALLBACK_CATEGORY } from "../categories/defaults.js";
import { getOwnedCategory } from "../categories/categories.service.js";
import { assertUsable } from "../transactions/transactions.service.js";
import type { ImportAi } from "./ai.js";
import { AI_CONCURRENCY, callWithRetry, createAiBudget, mapChunks, realClock, type RetryClock } from "./ai-retry.js";
import { markDuplicates } from "./duplicates.js";

// Cada item da resposta da IA é validado de novo aqui (S1): campo extra invalida o item.
const categorizeItem = z.strictObject({ i: z.number().int().min(0), c: z.string() });
const extractItem = z.strictObject({ i: z.number().int().min(0), date: z.string(), description: z.string(), amount: z.string() });

/**
 * Valida um item devolvido pela IA de extração contra a própria linha enviada (spec §13.3, S1):
 * o valor precisa ser um dos valores da linha e a data precisa cair no período. A descrição só é
 * aceita se estiver contida na linha; senão, usa o texto da linha sem a data e sem os valores.
 */
function acceptExtracted(
  line: string, item: { date: string; description: string; amount: string }, period: { from: string; to: string },
): ParsedRow | null {
  const occurredOn = resolveDayMonth(item.date.trim(), period.from, period.to);
  const value = parseStatementAmount(item.amount);
  if (!occurredOn || value === null) return null;
  const inLine = [...line.matchAll(AMOUNT_TOKEN)].map((m) => parseStatementAmount(m[0])).filter((v): v is number => v !== null);
  const match = inLine.find((v) => Math.abs(v) === Math.abs(value));
  if (match === undefined) return null;
  const expense = value < 0 || match < 0;
  // modelos às vezes repetem o valor na descrição: os valores saem dela
  const claimed = sanitizeText(item.description.replace(AMOUNT_TOKEN, " "));
  const fromLine = sanitizeText(line.replace(AMOUNT_TOKEN, " ").replace(/^\s*\d{2}\/\d{2}(?:\/\d{2,4})?/, ""));
  const description = redactPersonalData(
    claimed && normalizeText(line).includes(normalizeText(claimed)) ? claimed : fromLine,
  ).slice(0, 500);
  if (!description || description === "[removido]") return null;
  return { occurredOn, description, amountCents: Math.abs(value), type: expense ? "expense" : "income", externalId: null, origin: "pdf-ai" };
}

type ActiveCategory = { id: string; name: string; type: TransactionType; isFallback: boolean };

export interface ImportServiceOptions {
  now?: () => Date;
  clock?: RetryClock;
  log?: Pick<FastifyBaseLogger, "warn">;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DESCRIPTION_MAX = 140;
const SOURCE_DESCRIPTION_MAX = 500;

export function createImportService(db: Db, ai: ImportAi | null, opts: ImportServiceOptions = {}) {
  const clock = opts.clock ?? realClock;

  async function activeCategories(userId: string): Promise<ActiveCategory[]> {
    const load = () => selectActive(userId);
    const cats = await load();
    const missing = (["expense", "income"] as const).filter((t) => !cats.some((c) => c.isFallback && c.type === t));
    if (!missing.length) return cats;
    // conta criada pela versão anterior da API depois da migration 0002: "Outros" sem a marca (ou apagada)
    for (const type of missing) {
      await db.execute(sql`
        INSERT INTO app.categories (user_id, name, type, icon, color, is_fallback)
        VALUES (${userId}, ${FALLBACK_CATEGORY.name}, ${type}, ${FALLBACK_CATEGORY.icon}, ${FALLBACK_CATEGORY.color}, true)
        ON CONFLICT (user_id, type, lower(name)) DO UPDATE SET is_fallback = true, archived_at = NULL`);
    }
    return load();
  }

  async function selectActive(userId: string): Promise<ActiveCategory[]> {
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

    /** Linhas de PDF que o leitor não reconheceu → movimentos, pela IA, validados linha a linha. */
    async extractPdf(input: ImportPdfExtractInput): Promise<{ rows: ParsedRow[] }> {
      if (!ai) return { rows: [] };
      const period = { from: input.periodFrom, to: input.periodTo };
      const budget = createAiBudget(clock);
      const parts = await mapChunks(chunk(input.lines, AI_CHUNK_SIZE), AI_CONCURRENCY, async (lines) => {
        // remoção de dados pessoais de novo no servidor (defesa em profundidade, spec §4)
        const { data } = buildExtractPayload(lines);
        if (!data.lines.length) return [];
        const result = await callWithRetry((signal) => ai.extract(data, signal), budget, clock);
        if (!result.ok) {
          opts.log?.warn({ attempts: result.attempts, kind: result.kind, lines: data.lines.length }, "ia: bloco falhou");
          return [];
        }
        const seen = new Set<number>();
        const rows: ParsedRow[] = [];
        for (const raw of result.value) {
          const item = extractItem.safeParse(raw);
          if (!item.success || item.data.i >= data.lines.length || seen.has(item.data.i)) continue;
          seen.add(item.data.i);
          const row = acceptExtracted(data.lines[item.data.i]!.text, item.data, period);
          if (row) rows.push(row);
        }
        return rows;
      });
      return { rows: parts.flat() };
    },

    /** Grava o lote numa transação única: qualquer erro desfaz tudo (spec §8, S8). */
    async commit(userId: string, input: ImportCommitInput): Promise<ImportCommitResponse> {
      const dates = input.rows.map((r) => r.occurredOn).sort();
      return db.transaction(async (tx) => {
        const checked = new Set<string>();
        for (const r of input.rows) {
          const key = `${r.categoryId}|${r.type}`;
          if (checked.has(key)) continue;
          assertUsable(await getOwnedCategory(tx, userId, r.categoryId), r.type);
          checked.add(key);
        }
        const [imp] = await tx
          .insert(imports)
          .values({
            userId, fileName: input.fileName, format: input.format, typeFilter: input.typeFilter,
            periodFrom: dates[0]!, periodTo: dates[dates.length - 1]!, rowCount: input.rows.length,
          })
          .returning({ id: imports.id });
        await tx.insert(transactions).values(
            input.rows.map((r) => ({
              userId, importId: imp!.id, categoryId: r.categoryId, type: r.type, amountCents: r.amountCents,
              occurredOn: r.occurredOn,
              description: r.description.trim().slice(0, DESCRIPTION_MAX).trim() || null,
              sourceDescription: r.description.slice(0, SOURCE_DESCRIPTION_MAX),
              sourceKey: sourceKey(r.description),
              externalId: r.externalId,
            })),
          );
        return { importId: imp!.id, created: input.rows.length };
      });
    },

    /** Lotes do usuário, mais recentes primeiro, com quantos lançamentos restam e quantos foram editados. */
    async list(userId: string): Promise<ImportDto[]> {
      const rows = await db
        .select({
          id: imports.id, fileName: imports.fileName, format: imports.format, createdAt: imports.createdAt,
          rowCount: imports.rowCount,
          remaining: sql<number>`count(${transactions.id})::int`,
          edited: sql<number>`(count(${transactions.id}) FILTER (WHERE ${transactions.updatedAt} > ${transactions.createdAt}))::int`,
        })
        .from(imports)
        .leftJoin(transactions, eq(transactions.importId, imports.id))
        .where(eq(imports.userId, userId))
        .groupBy(imports.id)
        .orderBy(desc(imports.createdAt), desc(imports.id));
      return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
    },

    /** Desfaz o lote: apaga a importação e, em cascata, os lançamentos dela. 404 se não for do usuário. */
    async undo(userId: string, id: string): Promise<void> {
      if (!UUID.test(id)) throw notFound();
      const deleted = await db
        .delete(imports)
        .where(and(eq(imports.id, id), eq(imports.userId, userId)))
        .returning({ id: imports.id });
      if (deleted.length === 0) throw notFound();
    },
  };
}

export type ImportService = ReturnType<typeof createImportService>;
