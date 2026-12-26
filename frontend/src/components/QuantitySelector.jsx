import { Minus, Plus } from "lucide-react";

export default function QuantitySelector({ value, onChange, min = 1, max = Infinity, disabled = false, size = "md" }) {
  const small = size === "sm";
  const button = `flex items-center justify-center rounded-full text-stone-700 transition hover:bg-brand-50 hover:text-brand-800 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${
    small ? "size-8" : "size-10"
  }`;

  return (
    <div
      role="group"
      aria-label="Quantity"
      className="inline-flex items-center rounded-full border border-stone-300 bg-white p-0.5"
    >
      <button
        type="button"
        className={button}
        onClick={() => onChange(value - 1)}
        disabled={disabled || value <= min}
        aria-label="Decrease quantity"
      >
        <Minus className="size-4" />
      </button>
      <span
        aria-live="polite"
        className={`text-center font-semibold text-stone-900 tabular-nums ${small ? "w-8 text-sm" : "w-11 text-base"}`}
      >
        {value}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= max}
        aria-label="Increase quantity"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
