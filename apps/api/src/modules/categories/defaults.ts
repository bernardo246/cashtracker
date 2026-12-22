import { DEFAULT_CATEGORIES } from "@cash/shared";
import type { Db } from "../../db/client.js";
import { categories } from "../../db/schema.js";

type Executor = Pick<Db, "insert">;

/** "Outros": destino garantido da categorização (spec da importação §7.1). */
export const FALLBACK_CATEGORY = DEFAULT_CATEGORIES.find((c) => c.name === "Outros")!;

export async function seedDefaultCategories(tx: Executor, userId: string): Promise<void> {
  await tx.insert(categories).values(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId, isFallback: c.name === FALLBACK_CATEGORY.name })));
}
