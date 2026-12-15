import { importSuggestInput } from "@cash/shared";
import type { FastifyInstance } from "fastify";
import type { Env } from "../../config/env.js";
import { aiRateLimit } from "../../http/rate-limits.js";
import type { ImportService } from "./imports.service.js";

type Deps = { env: Env; imports: ImportService };

export const IMPORT_BODY_LIMIT = 1_048_576;

export function importRoutes(app: FastifyInstance, { env, imports }: Deps, done: () => void): void {
  // authenticate antes do rate limit (preHandler): a chave usa req.userId
  const ai = { preHandler: [app.authenticate], config: aiRateLimit(env), bodyLimit: IMPORT_BODY_LIMIT };

  app.post("/imports/suggest", ai, async (req) => imports.suggest(req.userId, importSuggestInput.parse(req.body)));

  done();
}
