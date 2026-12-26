import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RotateCw } from "lucide-react";
import { ErrorState, PageLoader } from "../components/Feedback";
import { StatusBadge } from "../components/OrderStatus";
import OrderSummary from "../components/OrderSummary";
import OrderTimeline from "../components/OrderTimeline";
import PageHeader from "../components/PageHeader";
import ProductImage from "../components/ProductImage";
import { getErrorMessage, orderApi } from "../services/api";
import { formatDate, formatDay, formatINR, formatTime } from "../utils/format";

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-stone-500">{label}</dt>
      <dd className="mt-1 font-semibold break-words text-stone-900">{children}</dd>
    </div>
  );
}

export default function OrderTracking() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");
      try {
        setOrder(await orderApi.tracking(orderId, { signal }));
      } catch (err) {
        if (signal?.aborted) return;
        const missing = [404, 422].includes(err.response?.status);
        setError(missing ? "We could not find this order in your account." : getErrorMessage(err, "Could not load the tracking details."));
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    const controller = new AbortController();
    setOrder(null);
    load(controller.signal);
    // Coming back to this tab shows the latest status.
    const onVisible = () => document.visibilityState === "visible" && load(controller.signal);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const crumbs = [{ label: "My orders", to: "/orders" }, { label: `Order #${orderId}` }];
  const back = (
    <Link to="/orders" className="btn btn-outline">
      <ArrowLeft className="size-4" /> My orders
    </Link>
  );

  if (!order || error) {
    return (
      <>
        <PageHeader title="Track order" crumbs={crumbs}>
          {back}
        </PageHeader>
        <div className="container-page max-w-6xl py-8 lg:py-12">
          {error ? <ErrorState title="Tracking not available" message={error} onRetry={() => load()} /> : <PageLoader label="Loading tracking details" />}
        </div>
      </>
    );
  }

  const cancelled = order.order_status === "cancelled";

  return (
    <>
      <PageHeader title={`Order #${order.id}`} subtitle={`Placed on ${formatDate(order.created_at)} at ${formatTime(order.created_at)}`} crumbs={crumbs}>
        {back}
      </PageHeader>

      <div className="container-page max-w-6xl space-y-6 py-8 lg:py-12">
        <section className="card p-5 sm:p-7" aria-label="Tracking">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-semibold">Tracking</h2>
              <StatusBadge status={order.order_status} />
            </div>
            <button type="button" onClick={() => load()} disabled={loading} className="btn btn-ghost">
              <RotateCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </button>
          </div>
          <dl className="mt-5 mb-8 grid gap-5 border-y border-stone-200 py-5 sm:grid-cols-3">
            {order.delivered_at ? (
              <Fact label="Delivered on">{formatDate(order.delivered_at)}</Fact>
            ) : (
              <Fact label="Estimated delivery">
                {cancelled ? "Order cancelled" : order.estimated_delivery ? formatDay(order.estimated_delivery) : "To be confirmed"}
              </Fact>
            )}
            <Fact label="Tracking number">{order.tracking_number ?? "Not assigned yet"}</Fact>
            <Fact label="Total amount">{formatINR(order.total)}</Fact>
          </dl>
          <OrderTimeline steps={order.timeline} />
        </section>

        <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-6">
            <section className="card overflow-hidden" aria-label="Products">
              <h2 className="px-5 pt-5 pb-3 text-xl font-semibold sm:px-7">Products</h2>
              {order.sellers.map((group) => (
                <div key={group.seller_id} className="border-t border-stone-200 px-5 py-4 sm:px-7">
                  <p className="text-sm text-stone-500">Sold by {group.seller_name}</p>
                  <ul className="mt-2 divide-y divide-stone-100">
                    {group.items.map((item, index) => (
                      <li key={`${item.product_id}-${index}`} className="flex items-center gap-4 py-2.5">
                        <ProductImage
                          product={{ name: item.product_name, image_url: item.image_url }}
                          className="size-12 shrink-0 rounded-lg"
                          iconClassName="size-6"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium break-words text-stone-900">{item.product_name}</p>
                          <p className="text-sm text-stone-600 tabular-nums">
                            Quantity: {item.quantity} × {formatINR(item.unit_price)}
                          </p>
                        </div>
                        <p className="shrink-0 font-semibold text-stone-900 tabular-nums">{formatINR(item.line_total)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>

            <section className="card p-5 sm:p-7" aria-label="Status updates">
              <h2 className="text-xl font-semibold">Status updates</h2>
              <ul className="mt-4 divide-y divide-stone-100">
                {order.history.map((entry) => (
                  <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap justify-between gap-x-4">
                      <p className="font-medium text-stone-900">{entry.label}</p>
                      <p className="text-sm text-stone-500">
                        {formatDate(entry.updated_at)}, {formatTime(entry.updated_at)}
                      </p>
                    </div>
                    <p className="mt-0.5 text-sm break-words text-stone-600">{entry.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <OrderSummary totals={order} title="Payment summary">
            <div className="border-t border-stone-200 pt-4">
              <p className="text-sm text-stone-500">Shipping address</p>
              <p className="mt-1 text-sm break-words whitespace-pre-line text-stone-800">{order.shipping_address}</p>
            </div>
          </OrderSummary>
        </div>
      </div>
    </>
  );
}
