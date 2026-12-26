import { formatINR, GST_RATE } from "../utils/format";

/** Subtotal, GST and total exactly as the backend calculated them. */
export default function OrderSummary({ totals, title = "Order summary", children, className = "" }) {
  return (
    <section className={`card p-6 ${className}`} aria-label={title}>
      <h2 className="text-xl font-semibold">{title}</h2>
      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-stone-600">Subtotal</dt>
          <dd className="font-semibold text-stone-900 tabular-nums">{formatINR(totals.subtotal)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-stone-600">GST ({GST_RATE}%)</dt>
          <dd className="font-semibold text-stone-900 tabular-nums">{formatINR(totals.gst_amount)}</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-dashed border-stone-300 pt-4">
          <dt className="text-base font-semibold text-stone-900">Total payable</dt>
          <dd className="text-2xl font-bold text-brand-800 tabular-nums">{formatINR(totals.total)}</dd>
        </div>
      </dl>
      {totals.discount > 0 && (
        <p className="mt-4 rounded-xl bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-800">
          You save {formatINR(totals.discount)} with offers. It is already taken off the subtotal.
        </p>
      )}
      {children && <div className="mt-6 space-y-3">{children}</div>}
    </section>
  );
}
