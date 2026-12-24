import type { ByCategoryReport, MonthlyReport, TransactionType } from "@cash/shared";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/session";

export type ReportPeriod = { month: string } | { year: number };

export function useByCategory(type: TransactionType, period: ReportPeriod) {
  const { api } = useSession();
  return useQuery({
    queryKey: ["reports", "by-category", type, period],
    queryFn: () => {
      const qs = "month" in period ? `month=${period.month}` : `year=${period.year}`;
      return api.request<ByCategoryReport>(`/reports/by-category?type=${type}&${qs}`);
    },
  });
}

/** Totais dos 12 meses que terminam em `until`. O mês atual não vai na URL: é o padrão da API, inclusive da antiga. */
export function useMonthlyReport(until: string, current: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: ["reports", "monthly", until],
    queryFn: () => api.request<MonthlyReport>(`/reports/monthly?months=12${until === current ? "" : `&until=${until}`}`),
  });
}
