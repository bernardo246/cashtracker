# Cash Tracker

Aplicação web (PWA, mobile-first) para registrar **entradas e saídas de dinheiro** por categoria e acompanhar a vida financeira em dashboards.

> **Status:** v1 implementada (web, API, testes e CI). Falta apenas publicar; veja o guia de deploy.
> Documentos:
> - Especificação: [`docs/superpowers/specs/2026-10-19-cash-tracker-design.md`](docs/superpowers/specs/2026-10-19-cash-tracker-design.md)
> - Guia de deploy: [`docs/deploy.md`](docs/deploy.md)
> - Configuração do Google OAuth: [`docs/setup-google-oauth.md`](docs/setup-google-oauth.md)
> - Plano de implementação: [`docs/superpowers/plans/2026-10-19-cash-tracker.md`](docs/superpowers/plans/2026-10-19-cash-tracker.md)

---

## Sumário

1. [Funcionalidades](#funcionalidades)
2. [Arquitetura](#arquitetura) — inclui [escalabilidade: do MVP ao produto](#escalabilidade-do-mvp-ao-produto)
3. [Como rodar localmente](#como-rodar-localmente)
4. [Stack](#stack)
5. [Decisões técnicas](#decisões-técnicas)
6. [Modelo de dados](#modelo-de-dados)
7. [Autenticação](#autenticação)
8. [Design system](#design-system)
9. [Deploy e custo zero](#deploy-e-custo-zero)
10. [Estrutura do repositório](#estrutura-do-repositório)
11. [Fora do escopo da v1](#fora-do-escopo-da-v1)

---

## Funcionalidades

**v1**

- Cadastro e login com **e-mail + senha** ou **conta Google** (OAuth 2.0 + PKCE). Mesma conta quando o e-mail coincide.
- **"Esqueceu a sua senha?"**: link de redefinição por e-mail, uso único, expira em 30 min.
- Lançamentos de **entrada** e **saída**: valor (R$), categoria, data e descrição opcional. Listar, editar e excluir.
- **Categorias**: cada usuário começa com um conjunto padrão e pode criar, editar, arquivar e excluir as suas. Categorias são separadas por tipo (entrada/saída).
- **Importação de extrato** (OFX, CSV/TXT e PDF em beta): o arquivo é lido no navegador, cada linha chega com uma categoria sugerida (histórico → regras → IA opcional → "Outros"), passa por **revisão obrigatória** com aviso de duplicados e transferências, e a importação inteira pode ser **desfeita** em Ajustes.
- **Dashboards**
  - **Fita dos meses**: os últimos 12 meses em barras, que também escolhem o período da tela. As setas ‹ › voltam 12 meses, e o mês escolhido acompanha a navegação (`?mes=`). Em Ajustes dá para trocar o estilo (Fita, Barras e linha ou Clássico); a escolha fica no aparelho.
  - **Visão geral**: saldo do mês, quanto entrou e saiu, as maiores categorias e os últimos lançamentos.
  - **Gastos** e **Entradas**: total do mês, comparação com o mês anterior, participação de cada categoria (tocar abre os lançamentos dela) e atalho "Ano todo".
- **PWA instalável** no celular e no computador, sem loja de apps:
  - Android / desktop (Chrome, Edge): botão "Instalar app".
  - iPhone (Safari): dica guiando "Compartilhar → Adicionar à Tela de Início".
- Interface **somente tema escuro**, responsiva com prioridade para mobile.

---

## Arquitetura

```
 Navegador (PWA)                 Vercel                       Render (Docker)            Supabase
┌──────────────┐   HTTPS   ┌───────────────────┐  rewrite  ┌──────────────────┐  pooler ┌──────────┐
│ Next.js app  │──────────▶│ seuapp.vercel.app │──/api/*──▶│ Fastify API      │────────▶│ Postgres │
│ (React, PWA) │◀──────────│ páginas + proxy   │◀──────────│ auth + finanças  │◀────────│          │
└──────────────┘           └───────────────────┘           └──────┬───────────┘         └──────────┘
                                                                  │ HTTPS
                                                   ┌──────────────┴─────────────┐
                                                   │ Google OAuth   │  Brevo API │
                                                   └────────────────────────────┘
```

- **Frontend** (Next.js) hospedado na **Vercel**.
- **Backend** (Fastify, TypeScript) em container **Docker** no **Render**.
- **Banco** Postgres no **Supabase**, usado apenas como banco (sem Supabase Auth, sem RLS). Somente a API acessa o banco.
- O navegador fala **apenas com o domínio da Vercel**. Um *rewrite* do Next.js encaminha `/api/*` para o Render. Assim todos os cookies são de primeira parte (ver [decisões](#decisões-técnicas)).

---

### Escalabilidade: do MVP ao produto

A arquitetura atual é de **MVP**. O desenho já permite escalar: a API não guarda estado entre requisições, a autenticação é por JWT, o extrato é lido no navegador e o banco é Postgres atrás de pooler. O que limita hoje são os **planos grátis** e **algumas peças que supõem uma única instância** da API. A estratégia é **escalar horizontalmente** (mais máquinas) e, antes disso, aumentar as máquinas atuais (vertical) para sair do nível de MVP.

#### Infraestrutura base

| Elemento | Hoje | Gargalo ao crescer | Escala horizontal | Escala vertical |
|---|---|---|---|---|
| **Frontend** (Vercel) | Hobby, proxy `/api/*` | Hobby proíbe uso comercial; o proxy soma latência | **Já escala sozinho**: CDN e funções da Vercel replicam automaticamente. Só falta o plano Pro | Não se aplica: a Vercel gerencia |
| **API** (Render) | 1 instância Free de 512 MB, dorme após 15 min | Cold start, uma máquina só, sem redundância | **Pronta no desenho**, porque não guarda estado. Precisa de: plano pago, 2 ou mais instâncias atrás do balanceador, autoscaling por CPU e memória, e tirar do processo o que é estado local (linhas abaixo) | Subir para 1–2 GB e 1–2 vCPU (argon2). Ganho rápido, mas com teto e ponto único de falha |
| **Banco** (Supabase Postgres) | Free, 500 MB, pooler | Espaço, conexões, pausa, backup | **Leitura:** réplicas para relatórios. **Escrita:** não escala horizontalmente de forma simples; o caminho é particionar `transactions` e, muito depois, sharding por usuário. O pooler já deixa N instâncias da API dividirem as conexões | **Caminho principal do banco**: planos maiores (CPU, RAM, disco, conexões) seguram muita carga antes de precisar de réplica |
| **Estado compartilhado** | Nenhum: limite de taxa na memória do processo | Com 2 instâncias, cada uma conta o limite sozinha | **Obrigatório**: Redis gerenciado (Upstash, Render Key Value) para limite de taxa e cache compartilhados | Um plano de Redis maior resolve por muito tempo |
| **Jobs em segundo plano** | `setInterval` na API (limpeza de tokens) e cron do GitHub (keep-alive) | Com N instâncias o job roda N vezes; com a API dormindo, não roda | **Fila + workers separados** (BullMQ no Redis ou pg-boss no Postgres): mais workers processam mais jobs, cada job uma vez só. Cron gerenciado para tarefas periódicas | Worker maior só ajuda em job pesado |
| **Observabilidade** | Logs do Render | Sem métricas, alertas nem rastreio | Necessária **para** escalar: logs centralizados com o id da instância, métricas por rota, Sentry | Não se aplica |
| **Borda e segurança** | URL do Render pública | Quem chama direto escapa do proxy e dos limites | Cloudflare/WAF na frente; API em rede privada ou com segredo compartilhado Vercel→API | Não se aplica |

#### Por funcionalidade

| Funcionalidade | Exige | Gargalo hoje | Escala horizontal | Escala vertical |
|---|---|---|---|---|
| **Login Google e e-mail/senha** | CPU (argon2), banco (refresh tokens) | argon2 pesado em 512 MB; limite de taxa em memória | Mais instâncias dividem os logins; a rotação de tokens já usa lock no Postgres. **Falta o limite de taxa no Redis** | Mais CPU por instância; manter o argon2 forte e escalar com máquinas |
| **Esqueci a senha** | E-mail transacional | Brevo Free: 300/dia; sem domínio próprio, cai no spam; envio dentro da requisição | E-mail vai para uma **fila**; N workers enviam com nova tentativa; o provedor (SES, Resend pago) escala do lado dele | Não se aplica: o limite é do provedor |
| **Lançamentos** | Leitura e escrita simples, paginação por cursor | Pouco: o índice certo já existe | A API escala com instâncias; escritas no primário, listagens podem ir à réplica (logo após salvar, ler do primário). Com milhões de linhas, **particionar por mês ou por usuário** | Banco maior aguenta muito volume antes de particionar |
| **Dashboards** | Somas por mês e categoria | Recalcula a cada abertura de tela | **Réplicas de leitura**, **cache no Redis** por usuário e mês, e tabela de agregados mensais | Mais RAM mantém os índices em memória e acelera as somas, até certo volume |
| **Categorias** | CRUD pequeno | Nenhum | Escala junto com a API; cache no cliente (React Query) | Não precisa |
| **Importação: leitura do arquivo** | CPU no navegador | Nenhum no servidor | **Já é horizontal por natureza**: cada usuário processa no próprio aparelho | Não se aplica |
| **Importação: categorização por IA** | Chamada externa lenta e instável | Roda dentro da requisição (até 45 s); o modelo grátis tem cota global pequena | **Fila + workers**: a requisição cria o job, a tela acompanha o progresso, N workers chamam a IA com controle de vazão global (Redis). **Cache por descrição** compartilhado. Modelo pago ou vários provedores | Máquina maior não ajuda: o tempo é de espera pela IA. Só a horizontal resolve |
| **Importação: gravar e desfazer** | Transação de até 1.000 linhas | Bom; lotes grandes seguram locks | Escala com as instâncias da API; com volume alto, gravar em blocos dentro da transação | Banco maior grava lotes mais rápido |
| **PWA** | Service worker e assets | Nenhum | **Já escala** via CDN e cache do navegador | Não se aplica |
| **Keep-alive** | Cron externo | Só existe por causa do plano grátis | **Remover** quando API e banco forem pagos e sempre ligados | — |

#### Ordem sugerida

1. **API:** máquina maior agora; depois horizontal, com Redis (limite de taxa e cache) e jobs numa fila.
2. **IA da importação:** só escala horizontalmente, com fila, workers e controle de vazão.
3. **Banco:** vertical primeiro; depois réplicas para leitura e, por último, particionamento.
4. **Frontend e leitura de extratos:** já escalam.

---

## Como rodar localmente

**Pré-requisitos:** Node 24 (use `fnm use` ou `nvm use`, que leem o `.nvmrc`), pnpm 10.34.7 via `corepack enable` e Docker.

```bash
docker compose up -d                      # Postgres 17 em localhost:5432
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm install
pnpm --filter @cash/api keys:generate     # cole JWT_PRIVATE_KEY e JWT_KEY_ID em apps/api/.env
pnpm dev                                  # web em :3000 e API em :4000
```

- Em `apps/api/.env`, `DATABASE_URL=postgres://cash:cash@localhost:5432/cash` para o `pnpm dev`. `host.docker.internal` só vale se você rodar o container da API localmente.
- Com `EMAIL_PROVIDER=console` os e-mails são impressos no terminal da API.
- **Abrir no celular pela rede local** (`http://<IP do computador>:3000`): ponha o IP em `allowedDevOrigins` (`apps/web/next.config.ts`) e `DEV_ALLOWED_ORIGINS=http://<IP>:3000` em `apps/api/.env`, e reinicie o `pnpm dev`. Entre com e-mail e senha: o Google não aceita login por IP.
- Login com Google local: veja [`docs/setup-google-oauth.md`](docs/setup-google-oauth.md) (redirect `http://localhost:3000/api/auth/google/callback`).

| Comando | O que faz |
|---|---|
| `pnpm test` | Testes unitários e de integração (precisa do Postgres do Docker) |
| `pnpm e2e` | E2E Playwright (iPhone e desktop), web em `:3100`, API em `:4100`, banco `cash_e2e` |
| `VISUAL=1 pnpm e2e visual` | Capturas das telas com dados de exemplo em 390, 820 e 1440 px, em `apps/web/test-results/visual/` |
| `pnpm lint` / `pnpm typecheck` | ESLint e TypeScript |
| `pnpm audit:ci` | `pnpm audit` (deve dar 0 vulnerabilidades) |
| `pnpm build` | Build de todos os pacotes |

### Reinstalar as dependências do zero

Para apagar todos os `node_modules` (raiz, `apps/*` e `packages/*`) e instalar tudo de novo, rode a partir da raiz do projeto:

```bash
# 1. Apagar todos os node_modules
find . -name node_modules -type d -prune -exec rm -rf {} +

# 2. Usar o Node 24 (lê o .nvmrc)
eval "$(fnm env)" && fnm use 24

# 3. Só se o comando pnpm não for encontrado
corepack enable && corepack prepare pnpm@10.34.7 --activate

# 4. Reinstalar exatamente as versões do pnpm-lock.yaml
pnpm install --frozen-lockfile

# 5. Subir o banco e rodar o projeto
docker compose up -d
pnpm dev
```

- O `@cash/shared` é recompilado sozinho antes de `dev`, `test`, `build`, `lint` e `typecheck`, e o `argon2` (nativo) é compilado pelo próprio `pnpm install`.
- Os arquivos `apps/api/.env` e `apps/web/.env.local` não são afetados.
- Os navegadores do Playwright ficam fora do `node_modules` (`~/Library/Caches/ms-playwright`). Se apagá-los também, reinstale com `pnpm --filter @cash/web exec playwright install chromium webkit`.

---

### Importação de extrato: ferramentas locais

Os extratos reais ficam em `docs/modelos_extrato/`, que **nunca** vai para o git. Três ferramentas leem essa pasta sem acessar a rede:

```bash
pnpm --filter @cash/web import:inspect docs/modelos_extrato/<arquivo>
```
Mostra o arquivo **mascarado** (dígitos viram `9` e nomes viram `X`), para ver a estrutura sem expor dados.

```bash
pnpm --filter @cash/web import:preview docs/modelos_extrato --comparar
```
Mostra **exatamente o que seria enviado à IA**, depois da remoção de CPF, CNPJ, conta, cartão e saldo. Grava um log por arquivo em `docs/modelos_extrato/_previa-ia/`. Com `--comparar`, o **terminal** mostra cada linha que iria para a IA como antes (`−`, com o trecho removido em vermelho) e depois (`+`, com o `[removido]` em verde); linhas sem alteração aparecem com `=`. O log traz o mesmo, com marcação de texto (`[-removido-]` / `{+[removido]+}`). Use `--tipo saidas` ou `--tipo entradas` para simular o filtro. O comando recusa gravar em pasta que não esteja ignorada pelo git.

```bash
pnpm --filter @cash/web import:check docs/modelos_extrato
```
Confere os leitores: para cada arquivo, mostra só o formato, as colunas detectadas, quantas linhas leu, o período e a **soma das saídas e das entradas**, para comparar com o extrato do banco. Não imprime nenhuma descrição.

## Stack

| Camada | Tecnologia |
|---|---|
| Monorepo | pnpm workspaces |
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui (Radix), Lucide React, TanStack Query, Serwist (PWA) |
| Fontes | Inter + JetBrains Mono via `@fontsource` (self-hosted) |
| Backend | Node.js 24, Fastify, TypeScript |
| Banco / ORM | PostgreSQL (Supabase), Drizzle ORM + driver `postgres`, migrations em SQL puro (sem `drizzle-kit`, que traz dependência vulnerável) |
| Lint | ESLint + `typescript-eslint` + `eslint-plugin-react-hooks` (sem `eslint-config-next`, que traz dependência vulnerável) |
| Validação | Zod, com schemas compartilhados entre front e back (`packages/shared`) |
| Auth | `jose` (JWT RS256 e verificação do ID Token do Google via JWKS), `argon2` (hash de senha) |
| E-mail | Brevo (API HTTP via `fetch` nativo) |
| Qualidade | `pnpm audit` na CI (GitHub Actions) bloqueando merge + Dependabot/Renovate |

As versões exatas estão no [plano de implementação](docs/superpowers/plans/2026-10-19-cash-tracker.md#global-constraints), verificadas com **zero vulnerabilidades** e sem conflitos de peer dependencies (TypeScript fixado em 6.0, porque o `typescript-eslint` ainda não suporta o 7).

---

## Decisões técnicas

| # | Decisão | Motivo | Alternativas descartadas |
|---|---|---|---|
| 1 | **Proxy `/api/*` pela Vercel** (rewrite) em vez de chamar o Render direto | Front e API ficam no mesmo domínio, então o cookie do refresh token é de primeira parte. O Safari/iOS (ITP) bloqueia cookies de terceiros, o que quebraria o login no celular | Cookie `SameSite=None` cross-domain (quebra no Safari); tokens em `localStorage` (vulnerável a XSS) |
| 2 | **Access token JWT RS256 (15 min) em memória + refresh token opaco (30 dias) em cookie `httpOnly; Secure; SameSite=Lax; Path=/api/auth`** | O access token não persiste no navegador; o refresh token não fica acessível a JavaScript | JWT longo sem refresh; sessão em `localStorage` |
| 3 | **Refresh token rotativo com detecção de reuso** | Cada uso gera um novo token. Se um token antigo reaparecer, a família inteira é revogada (sinal de roubo) | Refresh token fixo |
| 4 | **Fluxo OAuth feito no backend**, sem `passport` ou NextAuth | Os 10 passos (state, PKCE, troca do code, verificação do ID Token) ficam explícitos e auditáveis | NextAuth/Auth.js (auth no front); Supabase Auth |
| 5 | **Node + TypeScript no backend** | Mesma linguagem do front, tipos e validações compartilhados, um único ecossistema de dependências para auditar | Python/FastAPI; Java/Spring |
| 6 | **Fastify** em vez de NestJS | Menos dependências (facilita "0 vulnerabilidades") e cold start menor no Render | NestJS |
| 7 | **Drizzle ORM** | Leve, migrations em SQL puro, sem binário de engine | Prisma |
| 8 | **Conexão via pooler do Supabase (Supavisor)** | A conexão direta do Supabase é só IPv6; o Render não tem saída IPv6 | Conexão direta |
| 9 | **Brevo** para e-mail de redefinição de senha | Custo zero sem domínio próprio (verifica só o endereço remetente), 300 e-mails/dia, API HTTP | **Resend**: exige domínio verificado, e `*.vercel.app` não pode ser verificado. **Gmail SMTP**: o Render free bloqueia portas SMTP (25/465/587) |
| 10 | **Envio de e-mail atrás de uma interface `EmailSender`** | Trocar Brevo por Resend no futuro (ao comprar um domínio) é só configuração | — |
| 11 | **Dinheiro em centavos inteiros** (`bigint`) | Sem erros de arredondamento de ponto flutuante | `float`/`numeric` em reais |
| 12 | **Data do lançamento como `date`** (sem fuso) | O mês do lançamento é exatamente o que o usuário escolheu, sem deslocamentos de UTC | `timestamptz` |
| 13 | **Somente BRL** | Escopo da v1 | Multi-moeda |
| 14 | **Categorias arquivadas, não excluídas**, quando têm lançamentos | Preserva o histórico dos gráficos de meses passados | Exclusão em cascata |
| 15 | **Isolamento por `user_id` do JWT em toda consulta** | Um usuário nunca acessa dados de outro | RLS do Supabase (desnecessário, pois só a API acessa o banco) |
| 16 | **Keep-alive só do Supabase**: GitHub Actions faz `SELECT 1` direto no banco uma vez por dia, com um papel sem acesso às tabelas; o Render pode dormir | Pingar o `/health` a cada 10 min esbarrava no limite de taxa; o cold start de ~50 s do Render é aceitável | Ping no `/health` via cron-job.org |
| 17 | **PWA** em vez de app nativo | Instalável sem App Store/Play Store e sem custo | React Native / lojas |
| 18 | **Somente tema escuro** | Segue o Verdant (dark-first); um tema só reduz estados a testar | Claro + escuro |
| 19 | **Build do web com `next build --webpack`** | O plugin Serwist (service worker do PWA) exige webpack; o dev usa Turbopack | Build com Turbopack |
| 20 | **Gráficos em HTML e CSS** (fita dos meses e faixa de categorias), sem biblioteca | Menos JavaScript e acessibilidade mais simples: cada mês é um botão com os valores no nome | Recharts |
| 21 | **CSP com `style-src 'unsafe-inline'`** e `upgrade-insecure-requests` só em HTTPS | Estilos inline do Next/Radix/sonner; o upgrade quebraria o E2E e o dev em HTTP | CSP com nonce de estilo |
| 22 | **`TRUST_PROXY_HOPS=2` em produção** | IP real do cliente atrás do edge da Vercel e do load balancer do Render | Confiar em qualquer `X-Forwarded-For` |
| 23 | **Extrato lido no navegador; IA só como último recurso** (histórico → regras → IA → "Outros"), recebendo apenas a descrição sem dados pessoais e o tipo | O arquivo nunca sai do aparelho, custo zero, e a cada correção do usuário a IA é menos necessária | Enviar o arquivo ao servidor; mandar o extrato inteiro para a IA |
| 24 | **Desfazer importação por lote** (`imports` + `transactions.import_id` com `ON DELETE CASCADE`) | Reversível dias depois, sem segurar transação aberta | Transação do banco aberta até o usuário confirmar |

---

## Modelo de dados

| Tabela | Campos principais | Observações |
|---|---|---|
| `users` | `id` (uuid), `email` (único, case-insensitive), `name`, `avatar_url`, `password_hash` (nulo se só Google), `email_verified` | |
| `oauth_accounts` | `user_id`, `provider` (`google`), `provider_user_id` (`sub` do Google) | Único por (provider, sub). Vincula o Google ao usuário |
| `refresh_tokens` | `user_id`, `family_id`, `token_hash` (SHA-256), `expires_at`, `revoked_at`, `replaced_by` | Só o hash é salvo |
| `password_reset_tokens` | `user_id`, `token_hash`, `expires_at` (30 min), `used_at` | Uso único |
| `categories` | `user_id`, `name`, `type` (`income`/`expense`), `icon` (nome Lucide), `color`, `archived_at`, `is_fallback` | Única por (usuário, tipo, nome). "Outros" (`is_fallback`) não pode ser apagada nem arquivada |
| `transactions` | `user_id`, `category_id`, `type`, `amount_cents` (> 0), `occurred_on` (`date`), `description`, `import_id`, `source_description`, `source_key`, `external_id` | Índice em (`user_id`, `occurred_on`). Os campos `source_*` e `external_id` (FITID) só existem em lançamentos importados |
| `imports` | `user_id`, `file_name`, `format`, `type_filter`, `period_from`, `period_to`, `row_count` | Um lote por importação; apagar o lote apaga os lançamentos dele |

**Categorias padrão** (criadas no primeiro login):

- **Saída:** Delivery, Combustível, Mercado, Moradia, Transporte, Saúde, Lazer, Assinaturas, Outros.
- **Entrada:** Salário, Freelance, Investimentos, Presente, Outros.

---

## Autenticação

### Login com Google (OAuth 2.0 + PKCE, executado pelo backend)

1. Usuário clica **"Entrar com Google"** no Next.js.
2. Browser → `GET /api/auth/google` (proxy da Vercel → API).
3. A API gera `state` + `code_verifier`/`code_challenge` (PKCE S256), guarda ambos num cookie assinado de 5 min e redireciona para o Google.
4. O usuário escolhe a conta e consente (escopos `openid email profile`).
5. O Google redireciona para `https://<app>.vercel.app/api/auth/google/callback?code=...&state=...`.
6. A API valida o `state` e troca o `code` (+ `code_verifier`) por tokens.
7. A API **verifica o ID Token**: assinatura (JWKS do Google), `iss`, `aud` (= client ID), `exp`, `email_verified`.
8. A API cria ou encontra o usuário no banco (por `sub` do Google; senão, por e-mail verificado → vincula).
9. A API emite o **JWT RS256** (access) + **refresh token** (cookie `httpOnly`).
10. Redireciona para o frontend, já logado.

### E-mail e senha

- Senhas com **argon2id**.
- **Esqueceu a senha:** o usuário informa o e-mail. A API responde sempre a mesma mensagem (não revela se o e-mail existe) e, se existir, envia via Brevo um link com token aleatório (hash no banco, 30 min, uso único). Ao redefinir, todas as sessões do usuário são revogadas.

> Vinculação de contas, rotação de refresh token, CSRF e rate limiting: ver a spec (§6). Configuração do Google Cloud: [`docs/setup-google-oauth.md`](docs/setup-google-oauth.md).

---

## Design system

O visual combina dois documentos da raiz do repositório:

- [`design-system-verdant.md`](design-system-verdant.md): **base** do app (dark-first, verde esmeralda, foco em dados financeiros).
- [`design-system-medicalsports-locomotive.md`](design-system-medicalsports-locomotive.md): **camada editorial** complementar.

| Ponto | Origem | Aplicação |
|---|---|---|
| Cores, superfícies, semântica | Verdant | Verde `#3ECF8E` = entradas/ações; vermelho `#F87171` = saídas. Sem o acento vermelho editorial como cor de marca |
| Fontes | Verdant | Inter (interface) + JetBrains Mono (valores, números tabulares) |
| Tipografia display | Medical Sports × Locomotive | Telas de login/cadastro/reset e valor grande no topo das telas, que diminui para caber na largura |
| CTA em pílula (`radius 100px`) | Medical Sports | Ações principais de formulário ("Salvar", "Entrar", "Entrar com Google"). Demais botões com raio de 8px (Verdant) |
| Motion | Ambos | Easing `cubic-bezier(0.16, 1, 0.3, 1)` + durações 140–300 ms; respeita `prefers-reduced-motion`; sem scrollytelling |
| Componentes | Verdant | Tailwind, shadcn/ui (Radix), Lucide; gráficos em HTML e CSS |
| Navegação | Adaptação | Sidebar no desktop (só ícones no tablet); **barra inferior** no mobile (Visão geral · Lançamentos · **+** · Gastos · Ajustes), com Entradas como aba de Gastos |

---

## Deploy e custo zero

| Serviço | Uso | Plano | Limitações conhecidas |
|---|---|---|---|
| Vercel | Frontend + proxy `/api/*` | Hobby (grátis) | Uso não comercial |
| Render | API em Docker | Free | Dorme após 15 min sem tráfego (cold start de ~50 s, aceito); 750 h/mês |
| Supabase | Postgres | Free | Projeto pausa após 7 dias sem atividade (o keep-alive diário evita); 500 MB |
| Brevo | E-mail de redefinição de senha | Free | 300 e-mails/dia; remetente sem domínio próprio pode cair no spam |
| Google Cloud | OAuth 2.0 | Grátis | Escopos básicos (`openid email profile`) não exigem verificação do app |
| GitHub Actions | Keep-alive do Supabase | Grátis | Agendamento pode atrasar alguns minutos |

Passo a passo completo em [`docs/deploy.md`](docs/deploy.md).

---

## Estrutura do repositório

Estrutura:

```
cash_tracker/
├── apps/
│   ├── web/              # Next.js → Vercel (root directory: apps/web)
│   └── api/              # Fastify + Dockerfile → Render
├── packages/
│   └── shared/           # Schemas Zod e tipos compartilhados
├── docs/
│   ├── deploy.md         # Guia de deploy
│   ├── setup-google-oauth.md
│   └── superpowers/
│       ├── specs/        # Especificação de design
│       └── plans/        # Plano de implementação
├── design-system-verdant.md
├── design-system-medicalsports-locomotive.md
└── README.md
```

---

## Fora do escopo da v1

- Lançamentos recorrentes.
- Exportação CSV.
- Contas, investimentos e transferências (áreas do Verdant).
- Multi-moeda.
- Tema claro.
- Uso offline do PWA.
