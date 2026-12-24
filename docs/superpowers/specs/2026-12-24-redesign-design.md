# Redesign do Cash Tracker — Especificação de Design

- **Data:** 2026-12-24
- **Status:** implementado em 2026-12-24 na branch `redesign`; falta o PR
- **Branch:** `redesign`, criada a partir da `main` (`c58561e`)
- **Referência visual:** [Cash Tracker: proposta de redesign](https://claude.ai/artifact/RxU5XzWBa4cvymq7BcrMHC) (versão `1798124896-84f5`)
- **Spec base do app:** [`2026-10-19-cash-tracker-design.md`](2026-10-19-cash-tracker-design.md)

**Como ler as decisões:** **[você]** = pedido ou escolha do usuário. **[design]** = está na referência visual. **[proposta]** = decisão minha para algo que a referência não resolve; pode ser vetada na aprovação.

---

## 1. Objetivo

Trocar o visual do app pelo da referência, responsivo em computador e celular **[você]**. A leitura da ideia central, minha: abrir o app e entender o mês de relance. O saldo aparece grande, uma fita de 12 meses controla a tela e as listas perdem as caixas.

### Critérios de sucesso

- As telas da referência ficam reconhecíveis lado a lado com ela, em 1440 px e em 390 px, com dados reais.
- Nenhuma função atual desaparece, exceto as listadas em §7.
- Nenhuma rota tem rolagem horizontal da página em 360, 390, 768, 1024 e 1440 px.
- Todo alvo de toque tem pelo menos 44 px.
- Testes, lint, tipos, E2E e `pnpm audit` continuam limpos.

### Não-objetivos

- Tema claro.
- Mudança no banco de dados ou nas regras de importação, IA, login e segurança.
- Funções novas além das que a referência mostra.

### Anti-objetivos (falharia mesmo "funcionando")

- Ficar bonito com os dados de exemplo e quebrar com nome longo, valor de milhões ou mês vazio.
- Perder o **Desfazer** da importação ou a confirmação ao excluir.

---

## 2. Abordagens

| | Como seria | Prós | Contras |
|---|---|---|---|
| **A. Refazer cada tela no lugar (recomendada)** | Mesmas rotas, consultas e formulários; muda a marcação e entram componentes novos (§4) | Reaproveita o que já foi testado; um só sistema de estilo (Tailwind + tokens) | O CSS da referência precisa ser traduzido para Tailwind |
| B. Copiar o CSS da referência | `cash.css` entra no projeto e a marcação é reescrita para as classes dele | Fidelidade rápida | Dois sistemas de estilo convivendo; importação e cadastro ficariam no antigo |
| C. Versão nova em paralelo | Rotas novas ao lado das atuais, com troca no fim | Dá para comparar as duas | Código duplicado; a branch já isola o trabalho |

As cores, fontes e tempos de animação da referência já são os do app (`globals.css`), o que torna a A barata.

---

## 3. Navegação e estrutura

**Computador (a partir de 1024 px) [design]:** barra lateral de 232 px com o logo, **Novo lançamento** no topo e os 5 itens. O fundo do item ativo desliza de um para o outro. O conteúdo tem no máximo 1120 px.

**Tablet (768 a 1023 px) [proposta]:** a barra lateral só com ícones, como hoje. Conteúdo com tamanhos intermediários e seções em uma coluna.

**Celular (até 767 px) [design]:** barra inferior com Visão geral, Lançamentos, **+** no centro, Gastos e Ajustes. O botão flutuante sai, o que resolve o "+" que cobria valores na revisão da importação. Entradas passa a ser acessada pelo seletor **Gastos | Entradas** no topo da tela de Gastos.

**O mês acompanha a navegação [design]:** escolher agosto na Visão geral e abrir Gastos mostra agosto. O mês fica no endereço (`?mes=`), então voltar e recarregar funcionam **[proposta]**.

---

## 4. Peças compartilhadas

### 4.1 Fita dos meses

- Mostra 12 meses, com entradas para cima (verde) e saídas para baixo (vermelho) **[design]**.
- Por padrão termina no mês atual **[você]**.
- Tocar em um mês muda a tela inteira. O fundo de destaque desliza até ele.
- **Meses antigos [proposta]:** setas ‹ › nas pontas andam em blocos de 12 meses. A seta › fica desabilitada no bloco atual. Um mês antigo aberto por link já abre o bloco dele.
- **Virada de ano [proposta]:** quando a fita cruza dois anos, janeiro mostra o ano junto ("jan 27").
- Em Gastos só aparecem as barras de saída; em Entradas, só as de entrada **[design]**.
- No celular a fita rola para o lado e começa mostrando o mês escolhido.
- Cada mês é um botão cujo nome acessível traz os valores: "dezembro de 2026: entrou R$ X, saiu R$ Y".

### 4.2 Demais peças

- **Faixa de categorias:** barra única dividida pelas cores das categorias, na proporção do gasto.
- **Linha de lista:** ícone colorido, título, detalhe e valor, sem caixa em volta. O título é a descrição do lançamento, ou a categoria quando não há descrição **[design]**. Saídas ficam em branco com "−"; entradas, em verde com "+".
- **Seletor:** opções lado a lado com fundo que desliza.
- **Aviso rápido:** pílula clara embaixo, acima da barra no celular.

---

## 5. Telas da referência

### 5.1 Visão geral
- "Saldo de dezembro", o valor grande e "De cada R$ 100 que entraram, R$ 44 saíram." Sem entradas no mês: "Nada entrou neste mês."
- Entrou e Saiu ao lado (no celular, embaixo), depois a fita.
- **Para onde foi:** faixa e as 6 maiores categorias. Tocar em uma abre Gastos com ela expandida.
- **Últimos lançamentos:** os 6 mais recentes **do mês escolhido**. Hoje são os mais recentes de todo o histórico.

### 5.2 Lançamentos
- "Lançamentos de dezembro", Entrou e Saiu, a fita e os filtros: Todos, Entradas, Saídas e um botão por categoria que tem lançamento no mês.
- Lista agrupada por dia: número grande do dia, dia da semana e total. No computador o dia fica em uma coluna à esquerda.
- Filtro sem resultado mostra "Nenhum lançamento com esses filtros em dezembro." e **Limpar filtros** **[design]**. A categoria filtrada continua visível entre os botões mesmo sem lançamento no mês **[proposta]**.
- Continuam o carregamento por partes e o aviso "(parcial)" no total do último dia.
- **Importar extrato [proposta]:** botão secundário no cabeçalho, ao lado do título.

### 5.3 Gastos e Entradas
- Total do período, comparação com o mês anterior, seletor Gastos | Entradas, **Ano todo**, a fita e a faixa alta de categorias.
- Cada categoria mostra a diferença para o mês anterior, a porcentagem e o total. No celular a porcentagem some.
- Tocar na categoria abre os lançamentos dela ali mesmo; as outras cores da faixa ficam apagadas. Com mais de 30 lançamentos, aparece "Carregar mais" **[proposta]**. Tocar em um lançamento abre a edição **[proposta]**.
- **Ano todo [proposta]:** soma o ano do mês escolhido, de janeiro a dezembro. Em ano já encerrado, a fita mostra janeiro a dezembro dele e as setas trocam o ano. No ano atual, a fita não muda e destaca só os meses desse ano. No lugar da comparação aparece "N lançamentos".
- Se o mês anterior não tem nada registrado, a comparação não aparece **[proposta]**.

### 5.4 Novo lançamento
- **Computador:** painel de 460 px que entra pela direita. **Celular:** painel que sobe e ocupa quase a tela inteira, com o Salvar fixo embaixo e sem abrir o teclado sozinho, como hoje.
- **Valor:** preenche da direita para a esquerda, como maquininha. `4590` vira `45,90`; `45` vira `0,45`. Limite igual ao atual (R$ 1 bilhão).
- **Categoria:** grade de 3 colunas com ícone.
- **Data:** Hoje, Ontem e **Outro dia**, que abre o calendário do aparelho **[proposta]**.
- O botão diz o que vai salvar: "Salvar saída de R$ 45,90".
- Aberto a partir de Entradas, já vem como entrada **[design]**.
- **Importar extrato** abaixo do Salvar, só em lançamento novo: leva à importação e fecha o painel **[você]**.
- **Excluir** continua pedindo confirmação **[proposta]**; a referência exclui direto.

### 5.5 Ajustes
- Coluna do perfil: inicial do nome em um círculo, nome, e-mail, Salvar nome, formas de login, Instalar app e Sair. No iPhone, a instalação continua mostrando a instrução de Compartilhar.
- Categorias em blocos, 3 por linha (2 no celular). Tocar abre a edição logo abaixo, e a tela rola até ela.
- **O que a referência não mostra [proposta]:** bloco **Nova categoria** no fim da grade; escolha de ícone na edição; botão Excluir, com a confirmação atual. "Outros" não mostra Arquivar nem Excluir e mantém a explicação "Usada quando nenhuma outra serve".
- **Importações [proposta]:** seção abaixo de Categorias, com o Desfazer.

### 5.6 Login
- Formulário à esquerda e arte de barras à direita. No celular a arte vira uma faixa no topo. As barras são decorativas, sem dados de ninguém.

---

## 6. Telas que a referência não cobre

Todas são **[proposta]**, montadas com as peças do §4, sem mudar textos nem comportamento:

- **Criar conta, esqueci a senha e nova senha:** mesmo formato do login.
- **Importar extrato:** escolha do arquivo, aviso, senha do PDF, mês e colunas em formulário sem caixas; revisão com a linha de lista do §4.2. Selos, avisos e checkbox continuam.
- **Janelas de confirmação** (excluir, desfazer, aviso da importação): mesmo conteúdo, com os botões e cantos novos.
- **Carregando, erro e vazio:** toda tela mantém os três estados, no estilo novo.

---

## 7. O que muda ou sai

| Hoje | Depois |
|---|---|
| "Ver como tabela" nos gráficos | Sai. A lista de categorias já traz os valores em texto, e cada mês da fita informa os seus |
| Linha "Diferença" no gráfico mensal | Sai. O saldo do mês escolhido é o número grande |
| Últimos lançamentos de todo o histórico | Passa a ser do mês escolhido |
| Digitar `45` = R$ 45,00 | `45` = R$ 0,45 |
| Entradas na barra do celular | Vai para o seletor dentro de Gastos |
| Bibliotecas `recharts` (gráfico) e `vaul` (gaveta) | Saem por falta de uso: menos código baixado e menos dependências para auditar. Nenhuma biblioteca entra |

---

## 8. Servidor

Três acréscimos opcionais, sem mudança no banco. Chamadas antigas continuam valendo:

| Consulta | Acréscimo | Para quê |
|---|---|---|
| Totais por mês | `until=AAAA-MM` (padrão: mês atual; não aceita mês futuro) | Ver blocos antigos da fita |
| Lista de lançamentos | `year=AAAA`, no lugar de `month` (não aceita os dois) | Abrir uma categoria no "Ano todo" |
| Totais por categoria | `count` em cada categoria | "N lançamentos" no "Ano todo" |

Todas continuam filtradas pelo usuário logado, com validação e limite de requisições atuais.

**Ordem do deploy:** a Vercel costuma terminar antes do Render. Nesse intervalo a tela nova fala com a API antiga, então o app só envia `until` e `year` quando precisa e funciona sem o `count`. O uso normal do mês atual não depende da API nova.

---

## 9. Responsividade e acessibilidade

- O valor grande diminui para caber na largura. R$ 1.000.000.000,00 cabe em 360 px sem cortar.
- Nomes longos terminam em reticências; o valor nunca é cortado.
- As áreas seguras do iPhone (topo e barra inferior) são respeitadas.
- Animações desligam com "reduzir movimento".
- Teclado: tudo é alcançável, o foco é visível, e os painéis prendem o foco e fecham com Esc.
- Cor nunca é o único sinal: entradas e saídas têm "+" e "−", e o tipo é lido pelo leitor de tela.

---

## 10. Testes

- **Unidade:** bloco de 12 meses (virada de ano, mês antigo, ano encerrado e ano atual), campo de valor, comparação com o mês anterior, e cada tela nos estados carregando, erro, vazio e com dados.
- **API:** `until`, `year` e `count`, incluindo valores inválidos, `month` junto com `year` e isolamento entre usuários.
- **E2E:** os fluxos atuais adaptados ao novo texto do Salvar; navegação pela fita; rolagem horizontal nas 5 larguras do §1, incluindo a rota de importação.
- **Conferência visual:** capturas ao lado da referência em 390 e 1440 px, com banco local do Docker. O `apps/api/.env` aponta para produção e não será usado.

---

## 11. Etapas e entrega

Uma branch e um PR. Cada etapa termina com um resumo e espera o seu ok:

1. Servidor (§8).
2. Peças compartilhadas e navegação.
3. Visão geral.
4. Lançamentos e Novo lançamento.
5. Gastos e Entradas.
6. Ajustes.
7. Login, cadastro e senha.
8. Importação.
9. Limpeza das bibliotecas, E2E nas 5 larguras, conferência visual e README.

Push, PR e merge só com o seu pedido, porque o merge publica em produção.
