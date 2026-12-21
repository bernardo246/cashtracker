import { isBalanceLine } from "./text.js";

const R = "[removido]";

/** Remove dados pessoais antes de qualquer envio a serviço externo (spec §4). */
export function redactPersonalData(s: string): string {
  if (isBalanceLine(s)) return R;
  return s
    .replace(/[\w.+-]{1,64}@[\w-]{1,63}\.[\w.-]{2,63}/g, R) // e-mail (partes com tamanho máximo: S6)
    .replace(/(?:\+55\s?)?(?:\(\d{2}\)\s?|\b\d{2}\s)?\b9?\d{4}-\d{4}\b/g, R) // telefone
    .replace(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g, R) // CNPJ
    .replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g, R) // CPF
    .replace(/(?<![\d,.])(?:\d[ -]?){12,18}\d(?![\d,])/g, R) // cartão (13–19 dígitos)
    .replace(/\b(AG(?:[EÊ]NCIA)?|CONTA|C\/C|CC)(\s*:?\s*)\d(?:[\d.-]*\d)?/gi, (_m, label: string, sep: string) => `${label}${sep}${R}`)
    .replace(/(?<!\d)\d{6,}(?!\d|,\d{2})/g, R); // ids longos, CPF/CNPJ sem máscara
}
