# Importação de extrato bancário — Especificação de Design

- **Data:** 2026-12-08
- **Status:** aprovado em 2026-12-08; próximo passo: plano de implementação
- **Spec base do app:** [`2026-10-19-cash-tracker-design.md`](2026-10-19-cash-tracker-design.md)

---

## 1. Objetivo e por quê

Hoje cada lançamento é digitado à mão. A feature permite enviar o **extrato do banco** (OFX, CSV/TXT ou PDF) e transformar cada movimentação em um lançamento com a **categoria certa**, revisado pelo usuário antes de salvar.

O usuário escolhe o que entra:
- **Saídas e entradas** (padrão);
- **só saídas**;
- **só entradas**.

Bancos de referência do usuário: **Santander, Itaú e Inter**. Os três exportam CSV, PDF e OFX.

### Critérios de sucesso

- Importar um mês de extrato OFX desses bancos em menos de 1 minuto, incluindo a revisão.
- A maioria das linhas chega com a categoria certa. A taxa sobe a cada importação, porque o app aprende com as escolhas do usuário.
- Importar o mesmo período duas vezes não duplica lançamentos sem o usuário ver o aviso de duplicado.
- Qualquer importação pode ser desfeita com um botão, mesmo dias depois.
- Continua **custo zero** e com `pnpm audit` sem vulnerabilidades.

### Não-objetivos

- XLSX (os três bancos já exportam CSV e OFX; a biblioteca mais comum para Excel tem vulnerabilidades sem correção no npm).
- PDF escaneado (imagem, sem texto), porque exigiria OCR.
- Conexão direta com o banco (Open Finance).
- Importação automática ou agendada; ela é sempre iniciada pelo usuário.
- Criar categorias automaticamente.

### Anti-objetivos (falharia mesmo "funcionando")

- Salvar lançamentos sem o usuário revisar.
- Enviar o extrato inteiro, ou CPF, conta e saldo, para um serviço externo.
- Valores inventados ou trocados pela IA entrando sem o usuário ver a origem da linha.
- Uma tabela nova de "regras de categoria" para o usuário manter.

---

## 2. Decisões tomadas

| # | Decisão | Quem decidiu |
|---|---|---|
| 1 | Formatos: **OFX**, **CSV** (inclusive CSV com extensão `.txt`) e **PDF** | Usuário |
| 2 | Filtro de tipo: saídas + entradas (padrão), só saídas, só entradas. Linhas do tipo excluído são descartadas antes de qualquer categorização | Usuário |
| 3 | **Aviso antes de processar:** ao anexar o arquivo, um aviso lembra (a) de conferir se o período já foi importado e (b) que descrições sem categoria conhecida podem ir para uma IA externa. Só depois do **OK** o botão **Processar** é liberado | Usuário |
| 4 | **Tela de revisão obrigatória:** nada é salvo antes dela. Cada linha mostra uma caixa de inclusão, a data, a descrição, o valor, a categoria sugerida (editável) e a origem da sugestão | Usuário |
| 5 | **Duplicados:** a revisão marca as linhas que parecem já existir e deixa essas linhas desmarcadas por padrão. A decisão final é do usuário | Usuário (aviso) + Claude (detecção) |
| 6 | **Categorização híbrida**, nesta ordem: histórico do usuário → regras fixas no código → IA → "Outros" | Usuário |
| 7 | **IA gratuita via OpenRouter**, só como fallback. Recebe apenas a descrição e o tipo, escolhe só entre as categorias ativas do usuário e nunca cria categoria. Se falhar, a linha cai em "Outros" | Usuário |
| 8 | **Sem tabela de categorias ou regras nova:** a memória são os próprios lançamentos importados, que guardam a descrição original do banco | Usuário |
| 9 | **Desfazer importação:** cada importação vira um lote, e um botão apaga todos os lançamentos daquele lote. A gravação é tudo-ou-nada | Usuário (ideia) + Claude (lote em vez de transação aberta) |
| 10 | **PDF híbrido:** um leitor genérico por padrão (data + descrição + valor) processa o que reconhece. As linhas que sobram vão para a IA **depois** de remover CPF, CNPJ, agência, conta, cartão e saldo. Nomes dentro da descrição (ex.: PIX) podem ir; isso é aceito e coberto pelo aviso | Usuário |
| 11 | **CSV com colunas detectadas automaticamente** pelo conteúdo, sem configuração por banco | Usuário |
| 12 | O arquivo do extrato **nunca é salvo** e nem sai do aparelho: a leitura acontece no navegador | Claude (ver §4) |
| 13 | Desfazer um lote que tem lançamentos editados depois da importação: **apaga também**, com um aviso de quantos foram editados | Usuário (confirmado) |
| 14 | Ordem de entrega: OFX → CSV → PDF, numa mesma feature | Claude |
| 15 | **"Outros" protegido:** a categoria "Outros" de cada tipo não pode ser apagada nem arquivada (§7.1) | Usuário |
| 16 | **Transferências entre contas próprias e pagamento de fatura:** detectadas por descrição, vêm **desmarcadas** com selo, e a revisão **explica o motivo** ao usuário (§6.1) | Usuário (opção B + explicação na tela) |
| 17 | **Extratos reais do usuário em `docs/modelos_extrato/`** (ignorada pelo git) servem de referência para os leitores. Os testes do repositório usam fixtures sintéticas derivadas deles, sem dados reais (§11) | Usuário |

---

## 3. Abordagens consideradas

### Categorização
- **Só regras fixas.** Grátis e privado, mas erra muito e não aprende.
- **Só IA.** Melhor cobertura, mas manda todas as descrições para fora, depende de limites gratuitos e erra sem aprender.
- **Híbrido (escolhida):** histórico → regras → IA → "Outros". Aprende com as correções feitas na revisão e, a cada importação, envia menos dados para a IA.

### PDF
- **Um leitor por banco.** Preciso, mas quebra a cada mudança de layout do PDF.
- **IA lê o PDF inteiro.** Resiste a layouts, mas envia dados pessoais e a IA gratuita pode inventar valores.
- **Híbrido (escolhida):** leitor genérico + IA só para as linhas que sobram, já sem os dados pessoais. A revisão mostra a origem de cada linha.

### Desfazer
- **Transação do banco aberta até o usuário confirmar (ideia inicial).** Inviável: segura uma conexão indefinidamente e se perde quando o Render dorme ou reinicia.
- **Lote de importação (escolhida):** grava tudo numa transação curta e guarda o lote; o desfazer apaga o lote.

---

## 4. Arquitetura

### Onde cada parte roda

| Etapa | Onde | Por quê |
|---|---|---|
| Ler o arquivo (OFX, CSV, PDF) e extrair as linhas | **Navegador** | O arquivo nunca sai do aparelho; não precisa de upload multipart; não pesa no Render Free (512 MB) |
| Remover dados pessoais das linhas de PDF não reconhecidas | **Navegador** e de novo na **API** | Defesa em profundidade |
| Filtro de tipo | Navegador | Descarta cedo |
| Sugerir categorias e detectar duplicados | **API** | Precisa do banco (histórico, lançamentos existentes) e da chave do OpenRouter |
| Extrair linhas de PDF com IA | API | Chave secreta |
| Gravar o lote | API | Transação única |

O navegador envia à API apenas linhas estruturadas: data, descrição, valor em centavos, tipo e, no OFX, o ID da transação.

### Leitores (pacote `packages/shared` ou `apps/web/src/features/import/parsers`, a critério de quem implementar)

Todos devolvem `ParsedRow[]`:
```ts
type ParsedRow = {
  occurredOn: string;        // YYYY-MM-DD
  description: string;       // descrição original do banco, sem trim agressivo
  amountCents: number;       // sempre positivo
  type: "income" | "expense";
  externalId: string | null; // FITID no OFX; null nos outros
  origin: "ofx" | "csv" | "pdf" | "pdf-ai";
};
```

**OFX**
- Aceitar OFX 1.x (SGML, tags sem fechamento) e 2.x (XML). Parser próprio, sem dependência.
- Respeitar o cabeçalho de encoding (`CHARSET:1252` é comum nos bancos brasileiros).
- Ler `STMTTRN` dentro de `BANKTRANLIST`: `DTPOSTED` (data), `TRNAMT` (o sinal define o tipo), `FITID`, e `MEMO` ou `NAME` (descrição).
- Ler também extratos de cartão (`CCSTMTRS`).

**CSV / TXT**
- Detectar o encoding (UTF-8 com fallback para Windows-1252/ISO-8859-1, comum em bancos brasileiros) e o separador (`;`, `,`, tab).
- Pular as linhas de cabeçalho do banco (nome, agência, período) até a primeira linha com o mesmo número de colunas das seguintes.
- Detectar as colunas pelo conteúdo, usando o nome do cabeçalho só como dica:
  - **data:** a coluna em que a maioria dos valores é `dd/mm/aaaa` ou `dd/mm/aa`;
  - **valor:** uma coluna numérica no formato pt-BR (`-1.234,56`), ou um par de colunas débito/crédito;
  - **descrição:** a coluna de texto com mais variedade.
- Ignorar linhas de saldo ("SALDO ANTERIOR", "SALDO DO DIA").
- Se a detecção falhar, mostrar um passo único de mapeamento ("qual coluna é a data / descrição / valor?") com as 5 primeiras linhas como exemplo.

**PDF**
- Extrair o texto com `pdfjs-dist`, carregado só na tela de importação (lazy). Confirmar `pnpm audit` limpo antes de adotar.
- PDF com senha: pedir a senha no navegador, usar só para abrir o arquivo e não guardar nem enviar.
- Leitor genérico: reagrupar o texto em linhas pela posição vertical e aceitar as linhas que tenham data + descrição + valor (`48,90`, `-48,90`, `48,90 D`, `48,90 C`). Juntar descrições quebradas em duas linhas quando a linha seguinte não tiver data nem valor.
- As linhas candidatas que não forem reconhecidas, ou seja, que tenham algum número de valor mas não fechem o padrão, passam por **remoção de dados pessoais** e vão para a IA de extração (§5).
- PDF sem texto (escaneado): mostrar uma mensagem dizendo que não é suportado e sugerir OFX ou CSV.
- Marcar o PDF como **beta** na interface.

**Remoção de dados pessoais** (função única em `packages/shared`, usada no navegador e na API)
- Substituir por `[removido]`: CPF (com e sem máscara), CNPJ, sequências de agência e conta, números de cartão (13–19 dígitos, com ou sem espaços) e qualquer linha que contenha "SALDO".
- Ter testes com exemplos reais anonimizados.

---

## 5. Categorização e IA

### Chave de descrição (para o histórico)
Normalizar a descrição original para uma `source_key`:
- maiúsculas, sem acento;
- remover datas, horas, números com 3 ou mais dígitos, `*` e pontuação;
- remover prefixos genéricos (`PIX ENVIADO`, `PIX RECEBIDO`, `COMPRA CARTAO`, `PAG BOLETO`, `TED`, `DOC` e similares, numa lista no código);
- colapsar espaços.

Exemplo: `IFOOD *PIZZARIA 03/11` → `IFOOD PIZZARIA`.

### Ordem para cada linha
1. **Histórico:** existe lançamento do usuário com a mesma `source_key` e o mesmo tipo, numa categoria **não arquivada**? Usa a categoria do mais recente. Origem: `historico`.
2. **Regras fixas:** uma lista em código de palavra-chave → **nome de categoria padrão** (ex.: `IFOOD`, `RAPPI` → Delivery; `UBER`, `99APP` → Transporte; `POSTO`, `SHELL`, `IPIRANGA` → Combustível; `NETFLIX`, `SPOTIFY` → Assinaturas; `SALARIO`, `FOLHA` → Salário). A regra só se aplica se o usuário ainda tiver uma categoria ativa com esse nome e tipo. Origem: `regra`.
3. **IA:** todas as linhas que sobrarem vão numa **única chamada** por importação (em blocos de até 100 se passar disso). Origem: `ia`.
4. **"Outros"** do tipo correspondente. Origem: `padrao`.

As linhas que caem em "Outros" não ganham destaque especial além da origem.

### Chamada de categorização à IA
- Endpoint OpenRouter `chat/completions` com `fetch` nativo do Node, timeout de 20 s, sem retry automático.
- Envia: a lista de categorias ativas do tipo (id curto + nome) e as linhas (índice + descrição já sem dados pessoais + tipo). **Não** envia valor, data nem dados da conta.
- Pede resposta em JSON `[{ "i": 0, "c": "<id curto>" }]`, validada com Zod. Ids fora da lista e índices inválidos são descartados (a linha cai em "Outros").
- Qualquer erro (timeout, 429, JSON inválido, modelo indisponível) → todas as linhas pendentes caem em "Outros", e a revisão mostra um aviso discreto: "Não foi possível sugerir algumas categorias".

### Chamada de extração de PDF à IA
- Envia as linhas candidatas não reconhecidas, já sem dados pessoais, em blocos.
- Pede `[{ "date": "dd/mm", "description": "...", "amount": "-48,90" }]`, validado com Zod.
- Cada linha devolvida só é aceita se o **valor aparecer literalmente** no texto que foi enviado e a data cair no período do extrato. Isso barra valores inventados.
- As linhas aceitas entram com origem `pdf-ai` e aparecem destacadas na revisão.

### Configuração
- Variáveis novas na API, **opcionais**:
  - `OPENROUTER_API_KEY`;
  - `OPENROUTER_MODEL` (um modelo `:free`; usar o default sugerido pelo implementador).
- Sem a chave, a etapa de IA é pulada e a feature funciona com histórico, regras e "Outros".
- Documentar no `docs/deploy.md` a configuração de privacidade da conta OpenRouter. Alguns modelos gratuitos exigem permitir que o provedor registre os prompts, e isso precisa ficar explícito no aviso ao usuário.

### Limites
- Até **1.000 linhas** por importação.
- Rotas que chamam a IA: **10 por hora por usuário**, além do limite geral autenticado.
- Corpo das requisições de importação até 1 MB.

---

## 6. Duplicados

Uma linha é marcada como **possível duplicado** se existir um lançamento do usuário que:
- tenha o mesmo `external_id` (OFX), **ou**
- tenha a mesma data, o mesmo valor, o mesmo tipo **e** a mesma `source_key`. Se o lançamento existente não tiver `source_key` (foi digitado à mão), basta mesma data + valor + tipo.

Duplicados aparecem **desmarcados** e com o selo "⚠ possível duplicado", mas o usuário pode marcá-los. Dentro do próprio arquivo, linhas idênticas **não** são tratadas como duplicadas (duas compras iguais no mesmo dia existem).

---

## 6.1 Transferências e fatura do cartão

Linhas cuja descrição indica movimentação entre contas do próprio usuário ou pagamento de fatura entram na revisão **desmarcadas**, com o selo **"transferência/fatura"**. Padrões na lista do código: `TRANSF ENTRE CONTAS`, `TRANSFERENCIA ENTRE CONTAS`, `PAGAMENTO FATURA`, `PAG FATURA`, `PGTO CARTAO`, `APLICACAO`/`RESGATE` (investimento), e `PIX`/`TED` cujo destinatário contém o **nome do usuário** (campo `name` da conta, comparado sem acento e sem maiúsculas).

Se houver alguma linha assim, a revisão mostra um aviso fixo no topo:

> ℹ **N linhas vieram desmarcadas** porque parecem transferências entre suas contas ou pagamento de fatura do cartão. Se entrarem, o mesmo dinheiro conta duas vezes: como saída num extrato e entrada no outro, ou como fatura e como as compras dentro dela. Marque só se não for o caso.

O selo de cada linha tem um texto curto ao tocar ou passar o mouse, com o mesmo motivo. Se uma linha for duplicada **e** transferência, mostrar os dois selos.

---

## 7. Modelo de dados (migration `0002`)

```sql
CREATE TABLE app.imports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES app.users (id) ON DELETE CASCADE,
  file_name   text NOT NULL,             -- só o nome, para o histórico
  format      text NOT NULL CHECK (format IN ('ofx', 'csv', 'pdf')),
  type_filter text NOT NULL CHECK (type_filter IN ('all', 'expense', 'income')),
  period_from date,
  period_to   date,
  row_count   integer NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX imports_user_created_idx ON app.imports (user_id, created_at DESC);

ALTER TABLE app.transactions
  ADD COLUMN import_id          uuid REFERENCES app.imports (id) ON DELETE CASCADE,
  ADD COLUMN source_description text,  -- descrição original do banco (até 500 chars)
  ADD COLUMN source_key         text,  -- descrição normalizada (§5)
  ADD COLUMN external_id        text;  -- FITID do OFX

CREATE INDEX transactions_user_source_key_idx ON app.transactions (user_id, type, source_key)
  WHERE source_key IS NOT NULL;
CREATE INDEX transactions_user_external_idx ON app.transactions (user_id, external_id)
  WHERE external_id IS NOT NULL;
CREATE INDEX transactions_import_idx ON app.transactions (import_id) WHERE import_id IS NOT NULL;
```

- `ON DELETE CASCADE` em `import_id`: apagar o lote apaga os lançamentos dele.
- O campo `description` do lançamento recebe a descrição original **truncada em 140** (limite atual), e o usuário pode editá-lo depois. `source_description` e `source_key` não mudam com a edição.
- **Aprendizado com correções:** a memória (§5.1) usa a categoria **atual** dos lançamentos com aquela `source_key`. Se o usuário corrigir a categoria na revisão ou depois, a correção vale para as próximas importações, sem tabela extra.
- **Lançamento editado:** `updated_at > created_at`.

### 7.1 "Outros" protegido

```sql
ALTER TABLE app.categories ADD COLUMN is_fallback boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX categories_user_type_fallback_uq ON app.categories (user_id, type) WHERE is_fallback;
```

- **Migration:** para cada usuário e tipo, marca como `is_fallback` a categoria chamada "Outros" (sem diferenciar maiúsculas). Se ela foi arquivada, desarquiva. Se não existir, cria "Outros" com o ícone e a cor padrão.
- **Usuários novos:** `seedDefaultCategories` já cria as duas "Outros" com `is_fallback = true`.
- **API:**
  - `DELETE /categories/:id` numa categoria `is_fallback` → 400 `CATEGORY_PROTECTED` ("A categoria Outros não pode ser apagada.");
  - `PATCH` com `archived: true` → o mesmo erro;
  - renomear, trocar ícone e trocar cor continuam permitidos, porque a identificação é pelo flag e não pelo nome.
- **Web:** em Ajustes, a categoria protegida não mostra os botões de apagar e arquivar, e ganha um texto curto: "Usada quando nenhuma outra serve".
- O DTO de categoria ganha `isFallback: boolean`.
- Com isso, **o passo 4 da categorização sempre tem destino**, e o item 1 da §13 deixa de se aplicar.

---

## 8. API

Todas as rotas são autenticadas e seguem o padrão de `transactions.routes.ts` (Zod em `packages/shared/src/schemas/imports.ts`).

| Método e rota | Corpo / resposta | Observações |
|---|---|---|
| `POST /imports/suggest` | `{ rows: ParsedRow[] }` → `{ rows: [{ index, categoryId, source: 'historico'\|'regra'\|'ia'\|'padrao', duplicate: boolean }], aiFailed: boolean }` | Não grava nada. Limite de IA |
| `POST /imports/pdf-extract` | `{ lines: string[], periodFrom, periodTo }` → `{ rows: ParsedRow[] }` | Remove os dados pessoais de novo antes de enviar. Limite de IA |
| `POST /imports` | `{ fileName, format, typeFilter, rows: [ParsedRow & { categoryId }] }` → `{ importId, created }` | Uma transação: cria o lote e insere os lançamentos. Revalida cada categoria (dono, não arquivada, tipo igual). Qualquer erro desfaz tudo |
| `GET /imports` | → `[{ id, fileName, format, createdAt, rowCount, remaining, edited }]` | Histórico das importações |
| `DELETE /imports/:id` | → 204 | Apaga o lote e, em cascata, seus lançamentos. O aviso com o número de lançamentos editados vem do `GET` |

Depois de `POST /imports` e `DELETE /imports/:id`, o web invalida as queries `transactions` e `reports`.

---

## 9. Interface

### Entrada
Um botão **"Importar extrato"** na página **Lançamentos**, ao lado dos filtros, que leva à rota nova `/lancamentos/importar`. No celular, é uma tela inteira, no mesmo padrão do formulário de lançamento.

### Fluxo
```
1. Escolher arquivo            [Escolher arquivo]  extrato-nov.ofx
   O que importar              (•) Saídas e entradas  ( ) Só saídas  ( ) Só entradas

2. Aviso (modal) ─────────────────────────────────────────────
   ⚠ Antes de processar
   • Confira se este período já foi importado.
   • Descrições sem categoria conhecida podem ser enviadas a uma
     IA externa (sem CPF, conta ou saldo).
                                                     [OK]
   ──────────────────────────────────────────────────────────
   [Processar]   ← só habilitado depois do OK
   (PDF com senha: campo de senha aparece aqui)

3. Revisão
   42 linhas · 3 possíveis duplicados · R$ -2.315,40 / R$ +5.000,00
   ☑ 03/11  IFOOD *PIZZARIA    -48,90   [Delivery ▾]     histórico
   ☑ 04/11  PIX JOAO SILVA    -200,00   [Outros ▾]       IA
   ☐ 05/11  NETFLIX            -39,90   [Assinaturas ▾]  ⚠ possível duplicado
   ☑ 06/11  TED EMPRESA X  +5.000,00   [Salário ▾]      regra    ← linha "pdf-ai" ganha destaque
   [Salvar 40 lançamentos]

4. Concluído → toast "40 lançamentos importados" → volta a Lançamentos
```

- O **aviso aparece toda vez** que um arquivo é anexado. Trocar o arquivo exige um novo OK.
- O **resumo** no topo da revisão (contagem e totais) permite conferir contra o extrato. Para PDF, se o texto tiver um total identificável, mostrar a diferença em relação à soma extraída.
- **Histórico de importações** em **Ajustes**: lista com nome do arquivo, data, quantidade e o botão **Desfazer**. Ao desfazer, confirmar com: "Apagar 40 lançamentos desta importação? 3 foram editados depois." Uma linha ainda importada mostra o selo "importado" na lista de lançamentos *(opcional, a critério de quem implementar)*.
- Design: Verdant escuro, componentes existentes (`Dialog`, `DialogFullscreenContent`, `Button`, `sonner`).

---

## 10. Erros e casos de borda

| Caso | Comportamento |
|---|---|
| Arquivo sem nenhuma linha reconhecida | Mensagem "Não encontramos movimentações neste arquivo" com sugestão de outro formato |
| Arquivo acima de 5 MB | Bloqueado no navegador antes de ler |
| Todas as linhas filtradas pelo tipo | Mensagem "Nenhuma saída/entrada neste extrato" |
| Categoria arquivada ou apagada entre a revisão e o salvar | `POST /imports` falha inteiro com mensagem; a revisão recarrega as categorias |
| Render dormindo | O banner de "acordando" que já existe cobre esse caso |
| Ninguém marcado na revisão | Botão Salvar desabilitado |
| Valor zero ou acima do máximo atual | Linha descartada, com contagem "N linhas ignoradas" na revisão |

---

## 11. Testes

- **Leitores:** fixtures **sintéticas** que imitam a estrutura de cada banco, sem nenhum dado real: OFX 1.x/2.x com `CHARSET:1252`, CSV com `;` e com colunas débito/crédito, cabeçalho de banco antes da tabela, PDF com descrição em duas linhas.
- **Extratos reais de referência:** `docs/modelos_extrato/` (fora do git, porque `docs/` está no `.gitignore`) tem OFX, CSV, TXT, PDF e XLSX reais de duas contas. Eles servem para:
  - entender a estrutura de cada formato e banco;
  - gerar as fixtures sintéticas, com a mesma estrutura e os dados trocados;
  - um teste local opcional (`import:check`) que roda os leitores sobre essa pasta e imprime só números agregados (linhas, período, somas) para conferir com o extrato.
  Nenhum arquivo dessa pasta é commitado, e nenhum dado real entra nas fixtures. O XLSX continua fora do escopo.
- **Remoção de dados pessoais:** testes de unidade por padrão (CPF, CNPJ, conta, cartão, saldo).
- **`source_key`:** tabela de entradas e saídas esperadas.
- **API:** integração com Postgres (como as rotas atuais), com a IA mockada:
  - ordem histórico → regra → IA → padrão;
  - IA devolvendo id inválido;
  - timeout;
  - duplicados por FITID e por data/valor/chave;
  - transação tudo-ou-nada;
  - desfazer em cascata;
  - isolamento por usuário.
- **Web:** fluxo do aviso (Processar só após OK), filtro de tipo, revisão (desmarcar duplicados, trocar categoria, contagem do botão).
- **E2E:** importar um OFX de exemplo e desfazer.

---

## 12. O que fica a critério de quem implementar

- Onde ficam os leitores (`packages/shared` ou `apps/web`), desde que a remoção de dados pessoais e a `source_key` fiquem em `packages/shared`.
- O modelo `:free` default do OpenRouter e o texto exato do prompt.
- A lista inicial de regras fixas e de prefixos genéricos.
- A heurística exata de reconstrução de linhas do PDF.
- Se o selo "importado" aparece na lista de lançamentos.

---

## 13. Pontos resolvidos após a revisão do design (chamadas do Claude)

1. ~~Sem "Outros" ativo~~: resolvido pela categoria protegida (§7.1). `categoryId` nunca é nulo.
2. **Edição detectável:** `PATCH /transactions/:id` já grava `updated_at = now()` em qualquer alteração, inclusive só de categoria. Então `edited = updated_at > created_at` vale como está.
3. **Extração de PDF pela IA é linha a linha:** cada linha candidata vai com um índice, e a IA devolve `{ i, date, description, amount }`. O valor só é aceito se aparecer **literalmente** na linha de índice `i`, depois de normalizar espaços e de tirar o sufixo `D`/`C` e o sinal. O sinal e o `D`/`C` definem o tipo.
4. **Ano das datas no PDF:**
   - O leitor procura o período no texto (ex.: "Período: 01/11/2026 a 30/11/2026") ou datas completas `dd/mm/aaaa`.
   - Se não achar, a tela pede **mês/ano do extrato** antes de processar.
   - Datas `dd/mm` recebem o ano do período; num período que cruza a virada de ano, dezembro fica com o ano inicial.
5. **Falha parcial da IA:** os blocos que deram certo mantêm as sugestões, e só as linhas do bloco que falhou caem no fallback. `aiFailed: true` se qualquer bloco falhou.
6. **Limite de IA por requisição, não por bloco:** a divisão em blocos acontece **no servidor**. Uma chamada a `/imports/suggest` ou `/imports/pdf-extract` conta 1 no limite de 10 por hora.
7. **Tamanhos:**
   - `bodyLimit` de **1 MB** nas três rotas de escrita de importação (definido por rota).
   - `rows` com no máximo 1.000 itens.
   - `lines` com no máximo 2.000 itens de até 300 caracteres cada.
8. **Duplicados contra lançamentos digitados à mão:** o caso mais comum é o usuário ter digitado no dia a dia e depois importar o mês, e aí marcar o duplicado é o certo. O casamento é **um para um**: cada lançamento existente pode marcar no máximo uma linha do arquivo, de modo que duas compras iguais no mesmo dia, sendo uma já digitada, marcam só uma das duas.
9. **Histórico com categoria arquivada:** pula para o próximo lançamento mais recente com a mesma `source_key` e categoria ativa. Se nenhum existir, segue para as regras.
