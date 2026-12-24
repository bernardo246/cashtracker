import type { CATEGORY_COLORS } from "@cash/shared";

/** Nome falado de cada cor (o hexadecimal não diz nada para quem usa leitor de tela). */
export const COLOR_NAMES: Record<(typeof CATEGORY_COLORS)[number], string> = {
  "#3ECF8E": "Verde",
  "#60A5FA": "Azul",
  "#FBBF24": "Amarelo",
  "#F87171": "Vermelho",
  "#A78BFA": "Roxo",
  "#F472B6": "Rosa",
  "#34D399": "Verde-água",
  "#FB923C": "Laranja",
  "#22D3EE": "Ciano",
  "#94A69C": "Cinza",
};
