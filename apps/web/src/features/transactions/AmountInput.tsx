import { parseBrlToCents, type TransactionType } from "@cash/shared";
import { useLayoutEffect, useRef, type ClipboardEvent } from "react";
import { cn } from "@/lib/utils";
import { centsToInput, digitsToCents } from "./amount";

export interface AmountInputProps {
  cents: number;
  onChange: (cents: number) => void;
  type: TransactionType;
  error?: string;
}

const PLACEHOLDER = "0,00";

/** Valor em centavos, digitado como em maquininha: 4590 vira 45,90. Colar aceita um valor em reais. */
export function AmountInput({ cents, onChange, type, error }: AmountInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const text = centsToInput(cents);

  // o próximo dígito sempre entra no fim, mesmo depois de tocar no meio do número
  const caretToEnd = () => {
    const el = ref.current;
    if (!el || document.activeElement !== el) return;
    const end = el.value.length;
    if (el.selectionStart === el.selectionEnd && el.selectionStart !== end) el.setSelectionRange(end, end);
  };
  useLayoutEffect(caretToEnd, [text]);

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = parseBrlToCents(e.clipboardData.getData("text"));
    if (pasted !== null) onChange(pasted);
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="@container [--amount-max:46px] md:[--amount-max:56px]">
        <div className="flex items-baseline gap-2.5">
          <label htmlFor="amount" aria-hidden="true" className="num text-[22px] text-text-secondary">
            R$
          </label>
          <input
            ref={ref}
            id="amount"
            name="amount"
            type="text"
            aria-label="Valor"
            inputMode="numeric"
            enterKeyHint="done"
            autoComplete="off"
            placeholder={PLACEHOLDER}
            value={text}
            onChange={(e) => onChange(digitsToCents(e.target.value, cents))}
            onPaste={onPaste}
            onSelect={caretToEnd}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "amount-error" : undefined}
            // a fonte diminui para o valor caber inteiro; 48px são o "R$" e o espaço
            style={{ fontSize: `min(var(--amount-max), calc((100cqw - 48px) / ${Number(((text || PLACEHOLDER).length * 0.56).toFixed(2))}))` }}
            className={cn(
              "num h-15 w-full min-w-0 bg-transparent font-medium tracking-[-0.055em] caret-primary outline-none transition-colors duration-(--motion-normal) placeholder:text-text-muted md:h-18",
              type === "income" ? "text-success" : "text-text-primary",
            )}
          />
        </div>
      </div>
      {error ? (
        <p id="amount-error" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
