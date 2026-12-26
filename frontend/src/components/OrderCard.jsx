import { Store } from "lucide-react";

import { formatDate, formatINR, GST_RATE_LABEL } from "../format";

const STATUS_STYLES = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-sky-100 text-sky-800",
  shipped: "bg-indigo-100 text-indigo-800",
  delivered: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-stone-200 text-stone-600",
};

export function StatusBadge({ status }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLES[status] || ""}`}>
      {status}
    </span>
  );
}

/** Subtotal / GST / total rows. Every figure comes from the backend. */
export function TotalsRows({ totals }) {
  return (
    <dl className="space-y-1.5 text-sm">
      <div className="flex justify-between">
        <dt className="text-stone-600">Subtotal</dt>
        <dd data-testid="subtotal">{formatINR(totals.subtotal)}</dd>
      </div>
      <div className="flex justify-between">
        <dt className="text-stone-600">GST ({GST_RATE_LABEL})</dt>
        <dd data-testid="gst">{formatINR(totals.gst_amount)}</dd>
      </div>
      <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-semibold">
        <dt>Final total</dt>
        <dd data-testid="total">{formatINR(totals.total)}</dd>
      </div>
    </dl>
  );
}

/** One order with its items grouped by seller. `children` is for admin controls. */
export default function OrderCard({ order, showCustomer = false, children }) {
  return (
    <article className="card overflow-hidden" data-testid="order-card">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-stone-200 bg-stone-50 px-4 py-3">
        <h2 className="font-semibold">Order #{order.id}</h2>
        <StatusBadge status={order.status} />
        <span className="text-sm text-stone-500">{formatDate(order.created_at)}</span>
        <div className="ml-auto">{children}</div>
      </header>

      <div className="grid gap-4 p-4 md:grid-cols-[1fr_16rem]">
        <div className="space-y-3">
          {order.sellers.map((group) => (
            <section key={group.seller_id} className="rounded-lg border border-stone-200" data-testid="seller-group">
              <h3 className="flex items-center gap-2 border-b border-stone-200 px-3 py-2 text-sm font-semibold">
                <Store className="h-4 w-4 text-emerald-700" />
                {group.seller_name}
                <span className="ml-auto font-normal text-stone-600">Seller subtotal {formatINR(group.subtotal)}</span>
              </h3>
              <ul className="divide-y divide-stone-100">
                {group.items.map((line, index) => (
                  <li key={index} className="flex justify-between gap-3 px-3 py-2 text-sm">
                    <span>
                      {line.product_name}{" "}
                      <span className="text-stone-500">
                        × {line.quantity} @ {formatINR(line.unit_price)}
                      </span>
                    </span>
                    <span className="font-medium">{formatINR(line.line_total)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="space-y-3">
          <TotalsRows totals={order} />
          <div className="text-sm">
            {showCustomer && (
              <p className="mb-2">
                <span className="block text-xs font-medium tracking-wide text-stone-500 uppercase">Customer</span>
                {order.customer_name} <span className="text-stone-500">({order.customer_email})</span>
              </p>
            )}
            <span className="block text-xs font-medium tracking-wide text-stone-500 uppercase">Ship to</span>
            <p className="break-words whitespace-pre-line">{order.shipping_address}</p>
          </div>
        </div>
      </div>
    </article>
  );
}
