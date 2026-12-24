import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Lista carregando: linhas do mesmo tamanho das de verdade. */
export function RowsSkeleton({ label, rows = 5 }: { label: string; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-15 items-center gap-3.5 py-2">
          <Skeleton className="size-9.5 shrink-0 rounded-[10px]" />
          <Skeleton className="h-4 max-w-40 flex-1" />
          <Skeleton className="ml-auto h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

export function LoadError({ message, onRetry, disabled }: { message: string; onRetry: () => void; disabled?: boolean }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-4">
      <p className="text-text-secondary">{message}</p>
      <Button variant="secondary" disabled={disabled} onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}
