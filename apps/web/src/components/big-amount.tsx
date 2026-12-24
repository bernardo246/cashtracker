import { cn } from "@/lib/utils";

const EM_PER_CHAR = 0.56; // JetBrains Mono (0,6em) com o tracking de -0,055em, mais uma folga

/** Maior fonte que cabe na largura do contêiner sem cortar o valor, até o máximo da faixa de tela. */
export function bigFontSize(text: string): string {
  return `min(var(--big-max), calc(100cqw / ${Number((text.length * EM_PER_CHAR).toFixed(2))}))`;
}

interface BigAmountProps {
  text: string;
  tone?: "income" | "expense" | "neutral";
  "data-testid"?: string;
}

export function BigAmount({ text, tone = "neutral", "data-testid": testId }: BigAmountProps) {
  return (
    <div className="@container w-full">
      <p
        data-testid={testId}
        className={cn(
          "num leading-[1.1] font-medium tracking-[-0.055em] whitespace-nowrap [word-spacing:-0.22em]",
          tone === "income" ? "text-success" : tone === "expense" ? "text-danger" : "text-text-primary",
        )}
        style={{ fontSize: bigFontSize(text) }}
      >
        {text}
      </p>
    </div>
  );
}
