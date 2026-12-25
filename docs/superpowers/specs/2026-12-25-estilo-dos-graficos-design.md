# Estilo dos gráficos — Design

- **Data:** 2026-12-25
- **Status:** implementado em 2026-12-25; falta o PR
- **Branch:** `estilo-graficos`, a partir da `main` (`79c96ce`)

## O que é
Uma seção **Estilo dos gráficos** em Ajustes, para escolher como o gráfico dos meses aparece:

| Estilo | Como é |
|---|---|
| **Fita** (padrão) | O do redesign: entradas para cima, saídas para baixo |
| **Barras e linha** | Barras lado a lado, linha reta da diferença, só o mês escolhido em destaque |
| **Clássico** | O gráfico anterior ao redesign: cores cheias, linha curva, linhas de grade, valores na lateral e caixa com os números ao passar o mouse |

## Regras
- **Por aparelho:** a escolha fica no navegador. O banco e a API não mudam. Sem escolha, ou com valor inválido, vale a Fita.
- **Onde muda:** Visão geral e Lançamentos. Gastos e Entradas mostram um só dos valores, sem diferença para a linha, e continuam com a Fita.
- **Nos três:** tocar no mês escolhe o período, e as setas voltam 12 meses.
- **Diferença** = entradas − saídas. Negativa, a linha passa abaixo do zero.
- **Clássico no celular, no tablet e em Lançamentos:** sem os valores na lateral, porque o gráfico rola ou é baixo. A caixa aparece só na Visão geral, com mouse ou teclado.
- "Ver como tabela" não volta.
- Sem biblioteca nova: o desenho é em HTML e SVG.

## Abordagens
- **Redesenhar em HTML/SVG (escolhida):** os três estilos usam a mesma fita (botões, setas, rolagem) e só trocam o desenho.
- Trazer o `recharts` de volta: idêntico de graça, mas o mês não seria um botão, e voltam a biblioteca e suas dependências.
