import type { ByCategoryReport, MonthlyReport, TransactionType } from "@cash/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/session";

export type ReportPeriod = { month: string } | { year: number };

/**
 * Ao trocar de período os dados anteriores continuam disponíveis (`isPlaceholderData`) até a resposta chegar.
 * Quem usa mostra a lista apagada e nunca apresenta um total antigo como se fosse do período novo.
 */
export function useByCategory(type: TransactionType, period: ReportPeriod, { enabled = true }: { enabled?: boolean } = {}) {
  const { api } = useSession();
  return useQuery({
    queryKey: ["reports", "by-category", type, period],
    queryFn: () => {
      const qs = "month" in period ? `month=${period.month}` : `year=${period.year}`;
      return api.request<ByCategoryReport>(`/reports/by-category?type=${type}&${qs}`);
    },
    placeholderData: keepPreviousData,
    enabled,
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
