import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShoppingBag, ShoppingCart, Store, Trash2, TriangleAlert } from "lucide-react";
import { EmptyState, ErrorState, PageLoader, Spinner } from "../components/Feedback";
import OrderSummary from "../components/OrderSummary";
import PageHeader from "../components/PageHeader";
import ProductImage from "../components/ProductImage";
import QuantitySelector from "../components/QuantitySelector";
import { useCart } from "../context/CartContext";
import { productApi } from "../services/api";
import { formatINR, pluralize } from "../utils/format";

/**
 * The cart API returns names, prices, quantities and stock. Photos and
 * categories come from the product API, loaded once per product.
 */
function useProductDetails(productIds) {
  const [details, setDetails] = useState({});
  const key = productIds.join(",");

  useEffect(() => {
    let active = true;
    const missing = productIds.filter((id) => !(id in details));
    if (missing.length === 0) return undefined;
    Promise.allSettled(missing.map((id) => productApi.get(id))).then((results) => {
      if (!active) return;
      const loaded = {};
      results.forEach((result, index) => {
        loaded[missing[index]] = result.status === "fulfilled" ? result.value : null;
      });
      setDetails((current) => ({ ...current, ...loaded }));
    });
    return () => {
      active = false;
    };
    // `key` stands for productIds; `details` is only read to skip loaded ones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return details;
}

/** Units that can be ordered right now; null when unknown. */
const stockOf = (line, product) => line.available_stock ?? product?.stock ?? null;

function CartLine({ line, product, busy, onQuantity, onRemove }) {
  const stock = stockOf(line, product);
  const overStock = stock != null && line.quantity > stock;

  return (
    <li className={`flex gap-4 p-4 transition sm:gap-5 sm:p-5 ${busy ? "opacity-60" : ""}`}>
      <Link to={`/products/${line.product_id}`} className="size-20 shrink-0 overflow-hidden rounded-xl bg-sand sm:size-28">
        <ProductImage product={product ?? { name: line.product_name }} className="size-full" iconClassName="size-9" />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base leading-snug font-semibold sm:text-lg">
              <Link to={`/products/${line.product_id}`} className="hover:text-brand-700">
                {line.product_name}
              </Link>
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
              <Store className="size-3.5 shrink-0" />
              <span className="truncate">{line.seller_name}</span>
            </p>
            <p className="mt-1 text-sm text-stone-600 tabular-nums">
              {formatINR(line.unit_price)} each
              {line.original_unit_price > line.unit_price && (
                <s className="ml-2 text-stone-400">
                  <span className="sr-only">Original price </span>
                  {formatINR(line.original_unit_price)}
                </s>
              )}
            </p>
            {line.offer_title && (
              <p className="mt-1 inline-flex items-center rounded-full bg-harvest-100 px-2 py-0.5 text-xs font-semibold text-harvest-700">
                Offer: {line.offer_title}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onRemove}
            disabled={busy}
            aria-label={`Remove ${line.product_name} from cart`}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            <Trash2 className="size-4.5" />
          </button>
        </div>

        {overStock && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-red-600">
            <TriangleAlert className="size-3.5 shrink-0" />
            {stock === 0 ? "Now out of stock. Remove it to check out." : `Only ${stock} left. Reduce the quantity to check out.`}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
          <QuantitySelector size="sm" value={line.quantity} max={stock ?? Infinity} disabled={busy} onChange={onQuantity} />
          <p className="text-right">
            <span className="mr-2 text-xs text-stone-500">Subtotal</span>
            <span className="text-lg font-bold text-stone-900 tabular-nums">{formatINR(line.line_total)}</span>
          </p>
        </div>
      </div>
    </li>
  );
}

export default function Cart() {
  const { cart, lines, itemCount, loading, error, refresh, updateItem, removeItem, clearCart } = useCart();
  const [busyId, setBusyId] = useState(null);
  const [clearing, setClearing] = useState(false);
  const details = useProductDetails(lines.map((line) => line.product_id));

  // Prices and stock may have changed since the cart was last loaded.
  useEffect(() => {
    refresh();
  }, [refresh]);

  const withBusy = async (productId, action) => {
    setBusyId(productId);
    await action();
    setBusyId(null);
  };

  const handleClear = async () => {
    setClearing(true);
    await clearCart();
    setClearing(false);
  };

  const blocked = lines.some((line) => {
    const stock = stockOf(line, details[line.product_id]);
    return stock != null && line.quantity > stock;
  });

  let body;
  if (!cart && loading) {
    body = <PageLoader label="Loading your cart" />;
  } else if (!cart) {
    body = <ErrorState message={error || "Could not load your cart."} onRetry={refresh} />;
  } else if (lines.length === 0) {
    body = (
      <EmptyState
        icon={ShoppingCart}
        title="Your cart is empty"
        message="Add seeds, fertilizers and other supplies to get started."
        action={
          <Link to="/products" className="btn btn-primary">
            <ShoppingBag className="size-4" /> Browse products
          </Link>
        }
      />
    );
  } else {
    body = (
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <section className="card overflow-hidden" aria-label="Cart items">
          <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
            <p className="text-sm font-semibold text-stone-700">{pluralize(lines.length, "product")}</p>
            <button
              type="button"
              onClick={handleClear}
              disabled={clearing}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-500 transition hover:text-red-600 disabled:opacity-50"
            >
              {clearing ? <Spinner className="size-4" /> : <Trash2 className="size-4" />} Clear cart
            </button>
          </div>
          <ul className="divide-y divide-stone-100">
            {lines.map((line) => (
              <CartLine
                key={line.product_id}
                line={line}
                product={details[line.product_id]}
                busy={busyId === line.product_id || clearing}
                onQuantity={(quantity) => withBusy(line.product_id, () => updateItem(line.product_id, quantity))}
                onRemove={() => withBusy(line.product_id, () => removeItem(line.product_id, line.product_name))}
              />
            ))}
          </ul>
        </section>

        <OrderSummary totals={cart} title="Cart summary" className="lg:sticky lg:top-24">
          {blocked ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              Some items exceed the available stock. Update them to continue.
            </p>
          ) : (
            <Link to="/checkout" className="btn btn-primary btn-lg w-full">
              Proceed to checkout <ArrowRight className="size-4.5" />
            </Link>
          )}
          <Link to="/products" className="btn btn-ghost w-full">
            Continue shopping
          </Link>
        </OrderSummary>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Your cart"
        subtitle={cart && lines.length > 0 ? `${pluralize(itemCount, "item")} ready for checkout` : undefined}
        crumbs={[{ label: "Cart" }]}
      />
      <div className="container-page py-8 lg:py-12">{body}</div>
    </>
  );
}
