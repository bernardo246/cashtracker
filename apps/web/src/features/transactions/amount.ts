import { MAX_AMOUNT_CENTS } from "@cash/shared";

const nf = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Campo tipo maquininha: só os dígitos contam, e os dois últimos são os centavos. Acima do teto, nada muda. */
export function digitsToCents(text: string, previous: number): number {
  const cents = Number(text.replace(/\D/g, ""));
  return cents > MAX_AMOUNT_CENTS ? previous : cents;
}

/** 123456 → "1.234,56"; zero fica vazio para o "0,00" de exemplo aparecer. */
export function centsToInput(cents: number): string {
  return cents === 0 ? "" : nf.format(cents / 100);
}
