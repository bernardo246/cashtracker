import { z } from "zod";
import { transactionTypeSchema } from "./categories.js";
import { monthSchema, yearSchema } from "./transactions.js";

export const byCategoryQuery = z
  .strictObject({
    type: transactionTypeSchema,
    month: monthSchema.optional(),
    year: yearSchema.optional(),
  })
  .refine((v) => (v.month === undefined) !== (v.year === undefined), {
    message: "Informe month ou year (apenas um)",
  });

export const monthlyQuery = z.strictObject({
  months: z.coerce.number().int().min(1).max(24).default(12),
  /** Último mês da janela (padrão: mês atual). */
  until: monthSchema.refine((m) => m >= "2000-01", { message: "Mês inválido (a partir de 2000-01)" }).optional(),
});

export type ByCategoryQuery = z.infer<typeof byCategoryQuery>;
export type MonthlyQuery = z.infer<typeof monthlyQuery>;

export interface ByCategoryReport {
  period: { month?: string; year?: number };
  totalCents: number;
  items: {
    categoryId: string;
    name: string;
    icon: string;
    color: string;
    archived: boolean;
    totalCents: number;
    share: number;
    /** Lançamentos no período. Opcional: durante o deploy, a web pode falar com uma API que ainda não envia. */
    count?: number;
  }[];
}
export interface MonthlyReport {
  items: { month: string; incomeCents: number; expenseCents: number; balanceCents: number }[];
}
