import { isBalanceLine } from "./text.js";

const R = "[removido]";

// Hífen comum, hífens e travessões Unicode e o sinal de menos: PDFs trocam um pelo outro.
const D = "\\-\\u2010-\\u2015\\u2212";
const re = (source: string, flags = "g") => new RegExp(source, flags);

// Todas as regras têm repetições limitadas ou sem aninhamento ambíguo (S6: tempo linear).
const UUID = /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi; // chave PIX aleatória
const EMAIL = /[\p{L}\d._+-]{1,64}@[\w-]{1,63}\.[\w.-]{2,63}/gu; // partes com tamanho máximo
const MID_BALANCE = /\b(?:saldo|sdo)\b[^\d\n]{0,20}\d[\d.]{0,15},\d{2}(?:\s?[DC]\b)?/gi; // "… Saldo: R$ 1.234,56"
const MASKED_CPF = re(`[*•xX]{3}[. ]?\\d{3}[. ]?\\d{3}[${D} ]?[*•xX]{2}`);
const MASKED_CARD = /\d{4}[ .-]?[*•xX]{4}[ .-]?[*•xX]{4}[ .-]?\d{4}/g;
const CNPJ_ALNUM = re(`\\b[\\dA-Z]{2}\\.[\\dA-Z]{3}\\.[\\dA-Z]{3}\\/[\\dA-Z]{4}[${D}]?\\d{2}(?!\\d)`, "gi");
const CNPJ = re(`(?<![\\d.])\\d{2}[. ]?\\d{3}[. ]?\\d{3}[/ ]?\\d{4}[${D} ]?\\d{2}(?![\\d,])`);
const CARD = /(?<![\d,.])(?:\d[ .-]?){12,18}\d(?![\d,])/g; // 13 a 19 dígitos
const CPF = re(`(?<![\\d.])\\d{3}[. ]?\\d{3}[. ]?\\d{3}[${D}. ]?\\d{2}(?![\\d,])`);
const LABELLED = re(
  `\\b(AG\\/CC|AG(?:[EÊ]NCIA)?|CONTA|CTA|C\\/C|CC)(\\.?(?:[\\s${D}]*(?:CORRENTE|POUPAN[CÇ]A|SAL[AÁ]RIO|N[ºO°]?\\.?))?[\\s${D}]*[.:]?\\s*)\\d(?:[\\d./${D}]*[\\dX])?`,
  "gi",
);
const PHONE = re(
  `(?:\\+?55\\s?)?(?:\\(\\d{2}\\)\\s?|(?<!\\d)\\d{2}[\\s${D}])?(?<!\\d)(?:9\\d{4}[\\s.${D}]|\\d{4}[${D}])\\d{4}(?![\\d,])`,
);
const BARE_ACCOUNT = re(`(?<![\\d,./])(?:\\d{3,5}[/ ])?\\d{4,12}[${D}][\\dX](?![\\d\\p{L}])`, "giu"); // "12345-6", "0001 12345-6"
const LONG_ID = /(?<!\d)(?:\d{11,}|\d{6,}(?!\d|,\d{2}))/g; // ids; "123456,78" é valor e fica

/** Remove dados pessoais antes de qualquer envio a serviço externo (spec §4). Nomes ficam: a IA precisa deles. */
export function redactPersonalData(s: string): string {
  if (isBalanceLine(s) || /^\s*SDO\b/i.test(s)) return R;
  return s
    .replace(MID_BALANCE, R)
    .replace(UUID, R)
    .replace(EMAIL, R)
    .replace(PHONE, R) // antes de cartão/CNPJ: "+55 11 98765-4321" também tem 13 dígitos
    .replace(MASKED_CPF, R)
    .replace(MASKED_CARD, R)
    .replace(CNPJ_ALNUM, R)
    .replace(CNPJ, R)
    .replace(CARD, R)
    .replace(CPF, R)
    .replace(LABELLED, (_m, label: string, sep: string) => `${label}${sep}${R}`)
    .replace(BARE_ACCOUNT, R)
    .replace(LONG_ID, R);
}
