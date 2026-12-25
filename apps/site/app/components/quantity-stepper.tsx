import { useEffect, useState } from "react";

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  /** 0 lets the minus button take the last one out (the caller removes the line). */
  min?: number;
  max?: number;
  label?: string;
  /** What the minus button does when it takes the last one out. */
  removeLabel?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}

const buttonClass =
  "text-foreground hover:bg-accent focus-visible:ring-ring/50 flex h-full items-center justify-center text-base leading-none transition-colors focus-visible:ring-[3px] focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-40";

/** A whole-number quantity in one bordered control: minus, a field that can be cleared and retyped, plus. */
export function QuantityStepper({ value, onChange, min = 1, max = 99, label = "Quantity", removeLabel = "Remove from cart", disabled, size = "md", className = "" }: QuantityStepperProps) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const [text, setText] = useState(String(value));

  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    const parsed = Number(text);
    const next = text.trim() === "" || Number.isNaN(parsed) ? value : clamp(parsed);
    setText(String(next));
    if (next !== value) onChange(next);
  };
  const height = size === "sm" ? "h-8" : "h-9";
  const button = size === "sm" ? "w-8" : "w-9";

  return (
    <div role="group" aria-label={label} className={`bg-background border-input inline-flex ${height} shrink-0 items-stretch overflow-hidden rounded-md border ${className}`}>
      <button type="button" className={`${buttonClass} ${button}`} aria-label={value <= 1 && min === 0 ? removeLabel : "Decrease quantity"} disabled={disabled || value <= min} onClick={() => onChange(clamp(value - 1))}>
        <span aria-hidden="true">−</span>
      </button>
      <input
        inputMode="numeric"
        aria-label={label}
        disabled={disabled}
        value={text}
        onChange={(event) => setText(event.target.value.replace(/[^\d]/g, ""))}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
        className="focus-visible:ring-ring/50 w-9 border-x bg-transparent text-center text-sm font-semibold tabular-nums focus-visible:ring-[3px] focus-visible:outline-hidden disabled:opacity-50"
      />
      <button type="button" className={`${buttonClass} ${button}`} aria-label="Increase quantity" disabled={disabled || value >= max} onClick={() => onChange(clamp(value + 1))}>
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
