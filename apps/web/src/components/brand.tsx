import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="96 88 320 336" aria-hidden="true" className={cn("shrink-0 fill-primary", className)}>
      <path d="M381.51 150.69A163.84 163.84 0 1 0 381.51 361.31L333.82 321.29A101.5808 101.5808 0 1 1 333.82 190.71Z" />
    </svg>
  );
}

export function Brand({ size = 24 }: { size?: 24 | 28 }) {
  return (
    <p className="flex items-center gap-2.5 text-[17px] font-semibold tracking-[-0.01em]">
      <BrandMark className={size === 28 ? "size-7" : "size-6"} />
      Cash Tracker
    </p>
  );
}
