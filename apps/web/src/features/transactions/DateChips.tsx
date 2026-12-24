import { shiftDay, todaySaoPaulo } from "@cash/shared";
import { CalendarDays } from "lucide-react";
import type { MouseEvent } from "react";
import { chipClass } from "@/components/chip";
import { relativeDay } from "./TransactionRow";

interface DateChipsProps {
  value: string;
  onChange: (iso: string) => void;
  error?: string;
}

/** Hoje, Ontem ou outro dia pelo calendário do aparelho. */
export function DateChips({ value, onChange, error }: DateChipsProps) {
  const today = todaySaoPaulo();
  const quick = [{ label: "Hoje", iso: today }, { label: "Ontem", iso: shiftDay(today, -1) }];
  const other = !quick.some((q) => q.iso === value);

  const openPicker = (e: MouseEvent<HTMLInputElement>) => {
    try {
      e.currentTarget.showPicker();
    } catch {
      // navegador sem showPicker: o toque no próprio campo já abre o calendário
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Data" className="flex flex-wrap gap-2">
        {quick.map((q) => (
          <button key={q.label} type="button" aria-pressed={value === q.iso} onClick={() => onChange(q.iso)} className={chipClass(value === q.iso)}>
            {q.label}
          </button>
        ))}
        {/* o campo de data real cobre a pílula, transparente: um toque abre o calendário em qualquer aparelho */}
        <span
          className={chipClass(
            other,
            "relative has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background",
          )}
        >
          <CalendarDays className="size-4" aria-hidden="true" />
          {other ? relativeDay(value) : "Outro dia"}
          <input
            type="date"
            aria-label="Escolher data"
            value={other ? value : ""}
            onClick={openPicker}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "occurredOn-error" : undefined}
            // 16px: abaixo disso o iPhone dá zoom na página ao tocar
            className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
          />
        </span>
      </div>
      {error ? (
        <p id="occurredOn-error" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
