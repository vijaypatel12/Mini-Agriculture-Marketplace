import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CalendarClock, CalendarDays, ChevronDown, ClipboardList, MapPin, PartyPopper, Route, ShoppingBag, Store } from "lucide-react";
import { EmptyState, ErrorState, PageLoader, Spinner } from "../components/Feedback";
import InvoiceButton from "../components/InvoiceButton";
import { StatusBadge } from "../components/OrderStatus";
import PageHeader from "../components/PageHeader";
import ProductImage from "../components/ProductImage";
import { useToast } from "../context/ToastContext";
import { getErrorMessage, orderApi } from "../services/api";
import { formatDate, formatDay, formatINR, formatTime, GST_RATE, pluralize } from "../utils/format";

const PAGE_SIZE = 10;

function OrderDetails({ order }) {
  return (
    <div className="animate-fade-up space-y-6 border-t border-stone-200 p-5 [animation-duration:200ms] sm:p-6">
      <div className="space-y-4">
        {order.sellers.map((group) => (
          <div key={group.seller_id} className="overflow-hidden rounded-xl ring-1 ring-stone-200">
            <p className="flex items-center gap-2 bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-900">
              <Store className="size-4 shrink-0" /> {group.seller_name}
            </p>
            <ul className="divide-y divide-stone-100">
              {group.items.map((item, index) => (
                <li key={`${item.product_id}-${index}`} className="flex items-center gap-4 px-4 py-3">
                  <ProductImage
                    product={{ name: item.product_name, image_url: item.image_url }}
                    className="size-12 shrink-0 rounded-lg"
                    iconClassName="size-6"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-stone-900">{item.product_name}</p>
                    <p className="text-sm text-stone-500 tabular-nums">
                      {formatINR(item.unit_price)} × {item.quantity}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold text-stone-900 tabular-nums">{formatINR(item.line_total)}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="rounded-xl bg-cream p-4 ring-1 ring-stone-200">
          <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-stone-500 uppercase">
            <MapPin className="size-3.5" /> Shipping address
          </p>
          <p className="mt-2 text-sm leading-relaxed break-words whitespace-pre-line text-stone-800">{order.shipping_address}</p>
        </div>
        <dl className="space-y-2 rounded-xl bg-cream p-4 text-sm ring-1 ring-stone-200">
          <div className="flex justify-between">
            <dt className="text-stone-600">Subtotal</dt>
            <dd className="font-semibold tabular-nums">{formatINR(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-stone-600">GST ({GST_RATE}%)</dt>
            <dd className="font-semibold tabular-nums">{formatINR(order.gst_amount)}</dd>
          </div>
          <div className="flex justify-between border-t border-dashed border-stone-300 pt-2 text-base">
            <dt className="font-semibold text-stone-900">Total amount</dt>
            <dd className="font-bold text-brand-800 tabular-nums">{formatINR(order.total)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

function OrderCard({ order, defaultOpen }) {
  const [open, setOpen] = useState(defaultOpen);
  const items = order.sellers.flatMap((group) => group.items);
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const preview = items.map((item) => `${item.product_name} × ${item.quantity}`).join(", ");

  return (
    <article className="card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full flex-col gap-4 p-5 text-left transition hover:bg-brand-50/40 sm:flex-row sm:items-center sm:p-6"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-xl font-semibold">Order #{order.id}</h2>
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-stone-500">
            <CalendarDays className="size-4 shrink-0" />
            {formatDate(order.created_at)} at {formatTime(order.created_at)}
          </p>
          <p className="mt-2 truncate text-sm text-stone-700">{preview}</p>
        </div>
        <div className="flex items-center justify-between gap-5 sm:justify-end">
          <div className="sm:text-right">
            <p className="text-xs font-medium text-stone-500">{pluralize(units, "item")} · Total</p>
            <p className="text-2xl font-bold text-brand-800 tabular-nums">{formatINR(order.total)}</p>
          </div>
          <ChevronDown className={`size-5 shrink-0 text-stone-400 transition ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 px-5 py-3.5 sm:px-6">
        <p className="flex items-center gap-1.5 text-sm text-stone-600">
          {!["delivered", "cancelled"].includes(order.status) && order.estimated_delivery && (
            <>
              <CalendarClock className="size-4 shrink-0" /> Expected by {formatDay(order.estimated_delivery)}
            </>
          )}
          {order.status === "delivered" && order.delivered_at && <>Delivered on {formatDate(order.delivered_at)}</>}
        </p>
        <div className="flex flex-wrap gap-2">
          <InvoiceButton orderId={order.id} className="btn btn-outline" label="Invoice" />
          <Link to={`/orders/${order.id}/tracking`} className="btn btn-primary" aria-label={`Track order ${order.id}`}>
            <Route className="size-4" /> Track Order
          </Link>
        </div>
      </div>
      {open && <OrderDetails order={order} />}
    </article>
  );
}

export default function Orders() {
  const location = useLocation();
  const toast = useToast();
  const placedOrderId = location.state?.placedOrderId;

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const page = await orderApi.list({ skip: 0, limit: PAGE_SIZE }, { signal });
      setOrders(page);
      setHasMore(page.length === PAGE_SIZE);
    } catch (err) {
      if (signal?.aborted) return;
      setError(getErrorMessage(err, "Could not load your orders."));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await orderApi.list({ skip: orders.length, limit: PAGE_SIZE });
      // Skip any order already shown (a new one may have shifted the pages).
      setOrders((current) => {
        const seen = new Set(current.map((order) => order.id));
        return [...current, ...page.filter((order) => !seen.has(order.id))];
      });
      setHasMore(page.length === PAGE_SIZE);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not load more orders."));
    } finally {
      setLoadingMore(false);
    }
  };

  let body;
  if (loading) {
    body = <PageLoader label="Loading your orders" />;
  } else if (error) {
    body = <ErrorState message={error} onRetry={() => load()} />;
  } else if (orders.length === 0) {
    body = (
      <EmptyState
        icon={ClipboardList}
        title="No orders yet"
        message="When you place an order, it will show up here with its status."
        action={
          <Link to="/products" className="btn btn-primary">
            <ShoppingBag className="size-4" /> Start shopping
          </Link>
        }
      />
    );
  } else {
    body = (
      <div className="space-y-5">
        {orders.map((order) => (
          <OrderCard key={order.id} order={order} defaultOpen={order.id === placedOrderId} />
        ))}
        {hasMore && (
          <div className="pt-2 text-center">
            <button type="button" onClick={loadMore} disabled={loadingMore} className="btn btn-outline">
              {loadingMore && <Spinner className="size-4" />}
              {loadingMore ? "Loading…" : "Load older orders"}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader title="My orders" subtitle="Track the status of everything you have ordered." crumbs={[{ label: "My orders" }]} />
      <div className="container-page max-w-4xl py-8 lg:py-12">
        {placedOrderId && !loading && !error && (
          <div role="status" className="mb-6 flex animate-fade-up items-start gap-4 rounded-2xl bg-brand-700 p-5 text-white shadow-lg">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15">
              <PartyPopper className="size-5.5" />
            </span>
            <div>
              <p className="font-display text-xl font-semibold">Thank you! Order #{placedOrderId} is placed.</p>
              <p className="mt-1 text-sm text-brand-100">Use Track Order below to follow its progress.</p>
              <InvoiceButton orderId={placedOrderId} className="btn btn-accent mt-4" />
            </div>
          </div>
        )}
        {body}
      </div>
    </>
  );
}
