import { importCommitInput, importPdfExtractInput, importSuggestInput } from "@cash/shared";
import type { FastifyInstance } from "fastify";
import type { Env } from "../../config/env.js";
import { aiRateLimit, authedRateLimit } from "../../http/rate-limits.js";
import type { ImportService } from "./imports.service.js";

type Deps = { env: Env; imports: ImportService };

export const IMPORT_BODY_LIMIT = 1_048_576;

export function importRoutes(app: FastifyInstance, { env, imports }: Deps, done: () => void): void {
  // authenticate antes do rate limit (preHandler): a chave usa req.userId
  const ai = { preHandler: [app.authenticate], config: aiRateLimit(env), bodyLimit: IMPORT_BODY_LIMIT };

  const authed = { preHandler: [app.authenticate], config: authedRateLimit(env) };
  const idOf = (req: { params: unknown }) => (req.params as { id: string }).id;

  app.post("/imports/suggest", ai, async (req) => imports.suggest(req.userId, importSuggestInput.parse(req.body)));

  app.post("/imports/pdf-extract", ai, async (req) => imports.extractPdf(importPdfExtractInput.parse(req.body)));

  app.post("/imports", { ...authed, bodyLimit: IMPORT_BODY_LIMIT }, async (req, reply) =>
    reply.status(201).send(await imports.commit(req.userId, importCommitInput.parse(req.body))),
  );

  app.get("/imports", authed, async (req) => imports.list(req.userId));

  app.delete("/imports/:id", authed, async (req, reply) => {
    await imports.undo(req.userId, idOf(req));
    return reply.status(204).send();
  });

  done();
}
