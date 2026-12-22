import type { ImportCommitInput, ImportCommitResponse, ImportDto, ImportSuggestResponse, ParsedRow } from "@cash/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/session";

/** Depois de gravar ou desfazer: lançamentos, relatórios e histórico de importações mudaram. */
function useInvalidateAfterImport() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["transactions"] }),
      qc.invalidateQueries({ queryKey: ["reports"] }),
      qc.invalidateQueries({ queryKey: ["imports"] }),
    ]);
}

export function useSuggestImport() {
  const { api } = useSession();
  return useMutation({
    mutationFn: (rows: ParsedRow[]) =>
      api.request<ImportSuggestResponse>("/imports/suggest", { method: "POST", json: { rows } }),
  });
}

export function usePdfExtract() {
  const { api } = useSession();
  return useMutation({
    mutationFn: (input: { lines: string[]; periodFrom: string; periodTo: string }) =>
      api.request<{ rows: ParsedRow[] }>("/imports/pdf-extract", { method: "POST", json: input }),
  });
}

export function useCommitImport() {
  const { api } = useSession();
  const invalidate = useInvalidateAfterImport();
  return useMutation({
    mutationFn: (input: ImportCommitInput) =>
      api.request<ImportCommitResponse>("/imports", { method: "POST", json: input }),
    onSuccess: invalidate,
  });
}

export function useImports() {
  const { api } = useSession();
  return useQuery({ queryKey: ["imports"], queryFn: () => api.request<ImportDto[]>("/imports") });
}

export function useUndoImport() {
  const { api } = useSession();
  const invalidate = useInvalidateAfterImport();
  return useMutation({
    mutationFn: (id: string) => api.request<void>(`/imports/${id}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });
}
