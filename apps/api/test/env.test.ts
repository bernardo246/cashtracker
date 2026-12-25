import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { validEnvSource } from "./helpers/app.js";

describe("loadEnv", () => {
  it("rejeita EMAIL_PROVIDER=console em produção", () => {
    expect(() => loadEnv(validEnvSource({ NODE_ENV: "production", EMAIL_PROVIDER: "console" }))).toThrow(/EMAIL_PROVIDER/);
  });

  it("aceita console em desenvolvimento", () => {
    expect(loadEnv(validEnvSource({ NODE_ENV: "development", EMAIL_PROVIDER: "console" })).EMAIL_PROVIDER).toBe("console");
  });

  it("sem OPENROUTER_API_KEY o env é válido; string vazia conta como ausente", () => {
    expect(loadEnv(validEnvSource()).OPENROUTER_API_KEY).toBeUndefined();
    expect(loadEnv(validEnvSource({ OPENROUTER_API_KEY: "" })).OPENROUTER_API_KEY).toBeUndefined();
  });

  it("modelos: vazios usam os padrões (Gemma principal, Nemotron reserva)", () => {
    const env = loadEnv(validEnvSource({ OPENROUTER_MODEL: "", OPENROUTER_FALLBACK_MODEL: "" }));
    expect(env.OPENROUTER_MODEL).toBe("google/gemma-4-31b-it:free");
    expect(env.OPENROUTER_FALLBACK_MODEL).toBe("nvidia/nemotron-3.5-lightning:free");
  });

  it("OPENROUTER_FALLBACK_MODEL=none desliga a reserva", () => {
    expect(loadEnv(validEnvSource({ OPENROUTER_FALLBACK_MODEL: "none" })).OPENROUTER_FALLBACK_MODEL).toBeNull();
  });

  it("S10: OPENROUTER_MODEL com espaço ou URL é rejeitado pelo env", () => {
    expect(() => loadEnv(validEnvSource({ OPENROUTER_MODEL: "a b" }))).toThrow(/OPENROUTER_MODEL/);
    expect(() => loadEnv(validEnvSource({ OPENROUTER_FALLBACK_MODEL: "https://x.y/z?q=1" }))).toThrow(/OPENROUTER_FALLBACK_MODEL/);
  });

  it("AI_DEBUG_LOG_PAYLOAD=true com NODE_ENV=production é rejeitado", () => {
    expect(() => loadEnv(validEnvSource({ NODE_ENV: "production", AI_DEBUG_LOG_PAYLOAD: "true" }))).toThrow(/AI_DEBUG_LOG_PAYLOAD/);
    expect(loadEnv(validEnvSource({ AI_DEBUG_LOG_PAYLOAD: "true" })).AI_DEBUG_LOG_PAYLOAD).toBe(true);
    expect(loadEnv(validEnvSource()).AI_DEBUG_LOG_PAYLOAD).toBe(false);
  });

  it("DEV_ALLOWED_ORIGINS: lista de endereços extras, só fora de produção", () => {
    expect(loadEnv(validEnvSource()).DEV_ALLOWED_ORIGINS).toEqual([]);
    expect(loadEnv(validEnvSource({ DEV_ALLOWED_ORIGINS: "" })).DEV_ALLOWED_ORIGINS).toEqual([]);
    expect(loadEnv(validEnvSource({ DEV_ALLOWED_ORIGINS: "http://192.168.0.18:3000/, http://10.0.0.5:3000" })).DEV_ALLOWED_ORIGINS).toEqual([
      "http://192.168.0.18:3000", "http://10.0.0.5:3000",
    ]);
    expect(() => loadEnv(validEnvSource({ DEV_ALLOWED_ORIGINS: "192.168.0.18" }))).toThrow(/DEV_ALLOWED_ORIGINS/);
    expect(() => loadEnv(validEnvSource({ DEV_ALLOWED_ORIGINS: "*" }))).toThrow(/DEV_ALLOWED_ORIGINS/);
    expect(() => loadEnv(validEnvSource({ DEV_ALLOWED_ORIGINS: "http://192.168.0.18:3000", NODE_ENV: "production" }))).toThrow(/DEV_ALLOWED_ORIGINS/);
  });

  it("OPENROUTER_ALLOW_DATA_COLLECTION: padrão false; true libera", () => {
    expect(loadEnv(validEnvSource()).OPENROUTER_ALLOW_DATA_COLLECTION).toBe(false);
    expect(loadEnv(validEnvSource({ OPENROUTER_ALLOW_DATA_COLLECTION: "true" })).OPENROUTER_ALLOW_DATA_COLLECTION).toBe(true);
  });
});
