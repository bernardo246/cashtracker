import { DEFAULT_AI_MODELS } from "@cash/shared";
import { z } from "zod";

const bool = z
  .enum(["true", "false"])
  .default("true")
  .transform((v) => v === "true");

// Variáveis opcionais vindas vazias do .env ("CHAVE=") contam como ausentes.
const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);
// S10: nome de modelo, nunca URL nem texto livre.
const MODEL_ID = /^[A-Za-z0-9._:/-]{1,100}$/;

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    APP_URL: z.url(),
    // endereços extras aceitos no login em desenvolvimento (celular na rede local), separados por vírgula
    DEV_ALLOWED_ORIGINS: z
      .string()
      .default("")
      .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean))
      .pipe(z.array(z.url({ protocol: /^https?$/ }).transform((v) => new URL(v).origin))),
    DATABASE_URL: z.string().min(1),
    JWT_PRIVATE_KEY: z
      .string()
      .min(1)
      .transform((v) => Buffer.from(v, "base64").toString("utf8")),
    JWT_KEY_ID: z.string().min(1),
    COOKIE_SECRET: z.string().min(32),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    GOOGLE_REDIRECT_URI: z.url(),
    EMAIL_PROVIDER: z.enum(["brevo", "console", "memory"]),
    BREVO_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.email().optional(),
    EMAIL_FROM_NAME: z.string().min(1).default("Cash Tracker"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    RATE_LIMIT_ENABLED: bool,
    // saltos de proxy confiáveis para req.ip (produção: 2 = edge da Vercel + load balancer do Render)
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),
    // IA da importação (opcional): sem chave, a importação funciona com histórico, regras e "Outros".
    OPENROUTER_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    OPENROUTER_MODEL: z.preprocess(emptyToUndefined, z.string().regex(MODEL_ID).default(DEFAULT_AI_MODELS.primary)),
    // "none" desliga o modelo de reserva
    OPENROUTER_FALLBACK_MODEL: z
      .preprocess(emptyToUndefined, z.string().regex(MODEL_ID).default(DEFAULT_AI_MODELS.fallback ?? "none"))
      .transform((v) => (v === "none" ? null : v)),
    // true = aceita provedores que podem guardar/usar os textos (necessário para vários modelos :free).
    // A remoção de dados pessoais continua valendo. Padrão: false (só provedores que não guardam).
    OPENROUTER_ALLOW_DATA_COLLECTION: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    AI_DEBUG_LOG_PAYLOAD: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
  })
  .superRefine((env, ctx) => {
    if (env.AI_DEBUG_LOG_PAYLOAD && env.NODE_ENV === "production") {
      ctx.addIssue({ code: "custom", path: ["AI_DEBUG_LOG_PAYLOAD"], message: "AI_DEBUG_LOG_PAYLOAD só fora de produção" });
    }
    if (env.DEV_ALLOWED_ORIGINS.length > 0 && env.NODE_ENV === "production") {
      ctx.addIssue({ code: "custom", path: ["DEV_ALLOWED_ORIGINS"], message: "DEV_ALLOWED_ORIGINS só fora de produção" });
    }
    if (env.EMAIL_PROVIDER === "memory" && env.NODE_ENV !== "test") {
      ctx.addIssue({ code: "custom", path: ["EMAIL_PROVIDER"], message: "memory só com NODE_ENV=test" });
    }
    if (env.EMAIL_PROVIDER === "console" && env.NODE_ENV === "production") {
      ctx.addIssue({ code: "custom", path: ["EMAIL_PROVIDER"], message: "console não é permitido em produção (loga links de reset)" });
    }
    if (env.EMAIL_PROVIDER !== "brevo") return;
    for (const key of ["BREVO_API_KEY", "EMAIL_FROM"] as const) {
      if (!env[key]) {
        ctx.addIssue({ code: "custom", path: [key], message: "obrigatória com EMAIL_PROVIDER=brevo" });
      }
    }
  });

export type Env = z.infer<typeof schema>;

export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map((i) => i.path.join(".") || "(raiz)"))];
    throw new Error(`Variáveis de ambiente inválidas: ${keys.join(", ")}`);
  }
  return result.data;
}
