const LOW_STOCK = 5;

export default function StockBadge({ stock, className = "" }) {
  let tone = "bg-brand-50 text-brand-700 ring-brand-600/20";
  let dot = "bg-brand-500";
  let label = `In stock · ${stock} available`;

  if (stock === 0) {
    tone = "bg-red-50 text-red-700 ring-red-600/20";
    dot = "bg-red-500";
    label = "Out of stock";
  } else if (stock <= LOW_STOCK) {
    tone = "bg-harvest-50 text-harvest-700 ring-harvest-500/30";
    dot = "bg-harvest-500";
    label = `Only ${stock} left`;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tone} ${className}`}
    >
      <span className={`size-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
