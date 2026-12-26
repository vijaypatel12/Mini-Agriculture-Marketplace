import { formatINR, plural } from "./format";

/** An order's lines grouped by seller, with the totals underneath. */
export default function OrderDetails({ order }) {
  return (
    <div>
      <div className="space-y-3">
        {order.sellers.map((group) => (
          <div key={group.seller_id} className="overflow-hidden rounded-lg border border-stone-200">
            <div className="flex items-center justify-between gap-3 bg-stone-50 px-3 py-2 text-sm">
              <span className="font-medium text-stone-900">{group.seller_name}</span>
              <span className="text-stone-600 tabular-nums">
                {plural(group.items.length, "item")} · {formatINR(group.subtotal)}
              </span>
            </div>
            <ul className="divide-y divide-stone-100">
              {group.items.map((item, index) => (
                <li key={index} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate text-stone-900">{item.product_name}</p>
                    <p className="text-xs text-stone-500 tabular-nums">
                      {item.quantity} × {formatINR(item.unit_price)}
                      {item.product_id === null && " · product since deleted"}
                    </p>
                  </div>
                  <span className="text-stone-900 tabular-nums">{formatINR(item.line_total)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <dl className="mt-3 ml-auto max-w-xs space-y-1 text-sm tabular-nums">
        <div className="flex justify-between text-stone-600">
          <dt>Subtotal</dt>
          <dd>{formatINR(order.subtotal)}</dd>
        </div>
        <div className="flex justify-between text-stone-600">
          <dt>GST</dt>
          <dd>{formatINR(order.gst_amount)}</dd>
        </div>
        <div className="flex justify-between border-t border-stone-200 pt-1 font-semibold text-stone-900">
          <dt>Total</dt>
          <dd>{formatINR(order.total)}</dd>
        </div>
      </dl>
    </div>
  );
}
