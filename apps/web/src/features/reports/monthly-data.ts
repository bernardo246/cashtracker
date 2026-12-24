import type { MonthlyReport } from "@cash/shared";
import { shortMonth } from "@/features/period/period";

export type MonthlyItem = MonthlyReport["items"][number];

export interface ChartDatum {
  month: string;
  label: string;
  income: number;
  expense: number;
  balance: number;
}

export function toChartData(items: MonthlyItem[]): ChartDatum[] {
  return items.map((i) => ({
    month: i.month,
    label: shortMonth(i.month),
    income: i.incomeCents,
    expense: i.expenseCents,
    balance: i.balanceCents,
  }));
}
