# Cash Tracker

PWA de finanças pessoais em pt-BR, mobile-first: lançamentos, categorias, relatórios por mês e importação de extrato (OFX, CSV/TXT, PDF).

Monorepo pnpm 10, Node 24, TypeScript:

- `apps/web`: Next.js 16 (App Router), React 19, Tailwind 4, Radix, TanStack Query. Telas em `src/features/<área>`, peças comuns em `src/components`, E2E em `e2e/`.
- `apps/api`: Fastify 5, Drizzle, PostgreSQL. Rotas e serviços em `src/modules/<área>`, migrations em SQL em `src/db/migrations`.
- `packages/shared`: schemas Zod, tipos e regras usados pelos dois. É consumido pelo `dist/`.
- `docs/superpowers/`: specs e planos. `docs/deploy.md`: Vercel (web), Render (API), Supabase (banco).

## Comandos

Rode a partir da raiz.

| Para | Comando |
|---|---|
| Dev (web :3000, API :4000) | `pnpm dev` |
| Banco local (testes da API e E2E) | `docker compose up -d` / `docker compose stop` |
| Build | `pnpm build` |
| Lint / tipos | `pnpm lint` / `pnpm typecheck` |
| Lint de um arquivo | `pnpm --filter @cash/web exec eslint src/caminho.tsx` |
| Um arquivo de teste | `pnpm --filter @cash/web exec vitest run src/caminho.test.tsx --maxWorkers=2` |
| Testes ligados a um arquivo alterado | `pnpm --filter @cash/web exec vitest related src/caminho.tsx --run --maxWorkers=2` |
| Suíte completa | `pnpm -r --workspace-concurrency=1 --if-present test --maxWorkers=2` |
| E2E, um arquivo | `pnpm e2e transactions --project "Desktop Chrome" --workers=2` |
| E2E completo | `pnpm e2e --workers=2` |
| Vulnerabilidades (tem que dar 0) | `pnpm audit:ci` |

- Troque `@cash/web` por `@cash/api` ou `@cash/shared`; os caminhos são relativos ao pacote.
- Com `exec`, o build do `shared` não roda sozinho. Se mudou `packages/shared`, rode antes `pnpm --filter @cash/shared build`.
- `pnpm test` roda web e API ao mesmo tempo: use o comando da tabela, que faz um pacote por vez.
- Os testes da API já são em série (`fileParallelism: false`).
- `pnpm e2e` já faz o build da API e da web.

## Uso de recursos

O trabalho é em um notebook, muitas vezes na bateria.

- Durante o desenvolvimento, rode só os testes ligados aos arquivos alterados.
- No máximo 2 workers: `--maxWorkers=2` no Vitest, `--workers=2` no Playwright.
- Suíte completa e build: uma vez só, no final da tarefa.
- E2E: só no final, e só se a tarefa mudou tela ou fluxo. Nesse caso não rode `pnpm build` à parte: o E2E já faz o build.
- Não rode build, testes e lint ao mesmo tempo.
- Não use modo watch; sempre execução única (`vitest run` ou `--run`).
- Só suba servidor de dev ou Docker quando for necessário. No final, encerre o que você mesmo iniciou, e nunca processos que o usuário já tinha aberto.
- Não reinstale dependências se elas não mudaram.
- Nas buscas, ignore `node_modules`, `dist`, `build`, `.next`, `coverage`, `test-results`, `playwright-report` e `graphify-out`.
- Se um comando falhar 2 vezes pelo mesmo motivo, pare e explique em vez de continuar tentando.

## Cuidados

- `docs/modelos_extrato/` tem extratos reais: nunca abrir, copiar ou versionar.
- `pnpm dev` aplica migrations no banco do `apps/api/.env`, que pode ser o de produção. Não suba a API com ele nem grave dados sem o usuário pedir.
- Merge na `main` publica em produção. Push, PR e merge só quando o usuário pedir.

## Convenções

- Interface, comentários, nomes de testes e commits em português. Commits no formato `feat(web): …`, `fix(api): …`, `docs: …`.
- Dinheiro em centavos inteiros (`amountCents`). Datas como texto `AAAA-MM-DD`, com "hoje" no fuso de São Paulo (`packages/shared/src/dates.ts`).
- Entrada da API validada com schema Zod de `packages/shared/src/schemas`; erros com `AppError` (`apps/api/src/http/errors.ts`); toda consulta filtrada pelo usuário logado.
- SQL só pelo Drizzle ou pelo template `sql` com parâmetros. `sql.raw`, `.unsafe()` e `dangerouslySetInnerHTML` são barrados no lint.
- Imports relativos terminam em `.js` em `apps/api` e `packages/shared`; em `apps/web` use `@/`.
- Cores e tamanhos pelos tokens de `apps/web/src/app/globals.css`; classes combinadas com `cn()`. Só existe tema escuro.
- Testes ao lado do arquivo em `web` e `shared`; na API, a maioria em `apps/api/test`, com `buildTestApp`, `resetDb` e `registerUser`.
- Dependências com versão exata. O pnpm só aceita versões publicadas há 7 dias ou mais (`minimumReleaseAge`).
