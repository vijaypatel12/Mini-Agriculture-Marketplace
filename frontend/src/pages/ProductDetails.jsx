import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BadgePercent, PackageX, ReceiptIndianRupee, ShoppingCart, Store, Tag } from "lucide-react";
import { useTimeLeft } from "../components/Countdown";
import ProductPrice from "../components/ProductPrice";
import { formatTimeLeft } from "../utils/offers";
import { EmptyState, ErrorState, Spinner } from "../components/Feedback";
import PageHeader from "../components/PageHeader";
import ProductGrid from "../components/ProductGrid";
import ProductImage from "../components/ProductImage";
import QuantitySelector from "../components/QuantitySelector";
import StockBadge from "../components/StockBadge";
import { useCart } from "../context/CartContext";
import { getErrorMessage, productApi } from "../services/api";
import { formatDate, formatINR, GST_RATE } from "../utils/format";

function DetailsSkeleton() {
  return (
    <div className="container-page grid gap-10 py-10 lg:grid-cols-2" role="status" aria-label="Loading product">
      <div className="skeleton aspect-square rounded-3xl" />
      <div className="space-y-5 py-4">
        <div className="skeleton h-6 w-28 rounded-full" />
        <div className="skeleton h-10 w-3/4" />
        <div className="skeleton h-9 w-32" />
        <div className="skeleton h-24 w-full" />
        <div className="skeleton h-14 w-full rounded-full" />
      </div>
    </div>
  );
}

export default function ProductDetails() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { addItem, lines } = useCart();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null); // { notFound, message }
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      setRelated([]);
      try {
        const item = await productApi.get(productId, { signal });
        setProduct(item);
        setQuantity(1);
        setLoading(false);
        // Related products are a bonus; the page works without them.
        productApi
          .list({ category_id: item.category.id, limit: 9 }, { signal })
          .then((page) => setRelated(page.items.filter((other) => other.id !== item.id).slice(0, 4)))
          .catch(() => {});
      } catch (err) {
        if (signal?.aborted) return;
        const status = err.response?.status;
        setError({
          notFound: status === 404 || status === 422,
          message: getErrorMessage(err, "Could not load this product."),
        });
        setLoading(false);
      }
    },
    [productId],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // The offer stops being shown the moment its countdown reaches zero.
  const offerTimeLeft = useTimeLeft(product?.offer?.end_date);

  if (loading) return <DetailsSkeleton />;

  if (error) {
    return (
      <div className="container-page py-16">
        {error.notFound ? (
          <EmptyState
            icon={PackageX}
            title="Product not found"
            message="This product may have been removed from the marketplace."
            action={
              <Link to="/products" className="btn btn-primary">
                Browse all products
              </Link>
            }
          />
        ) : (
          <ErrorState message={error.message} onRetry={() => load()} />
        )}
      </div>
    );
  }

  const inCart = lines.find((line) => line.product_id === product.id)?.quantity ?? 0;
  const canAdd = Math.max(product.stock - inCart, 0);
  const soldOut = product.stock === 0;
  const offer = offerTimeLeft > 0 ? product.offer : null;
  // An offer with a minimum order amount depends on the whole cart, so the
  // estimate below only uses the discount when it is unconditional.
  const unitPrice = offer && !offer.minimum_order_amount ? offer.discounted_price : product.price;

  const handleAdd = async () => {
    setAdding(true);
    const added = await addItem(product, quantity);
    setAdding(false);
    if (added) setQuantity(1);
  };

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Products", to: "/products" },
          { label: product.category.name, to: `/products?category=${product.category.id}` },
          { label: product.name },
        ]}
      />

      <div className="container-page py-8 lg:py-12">
        <button type="button" onClick={() => navigate(-1)} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-stone-600 hover:text-brand-700">
          <ArrowLeft className="size-4" /> Back
        </button>

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="animate-fade-up overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm lg:sticky lg:top-24 lg:self-start">
            <ProductImage
              product={product}
              className={`aspect-square w-full ${soldOut ? "opacity-70 grayscale" : ""}`}
              iconClassName="size-32"
            />
          </div>

          <div className="animate-fade-up [animation-delay:80ms]">
            <Link
              to={`/products?category=${product.category.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-600/20 ring-inset hover:bg-brand-100"
            >
              <Tag className="size-3" /> {product.category.name}
            </Link>

            <h1 className="mt-4 text-3xl font-semibold sm:text-4xl">{product.name}</h1>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              <ProductPrice size="lg" price={product.price} offer={offer} />
              <StockBadge stock={product.stock} />
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-stone-500">
              <ReceiptIndianRupee className="size-4" /> Price per unit. GST at {GST_RATE}% is added at checkout.
            </p>

            {offer && (
              <div className="mt-5 flex items-start gap-3 rounded-2xl bg-harvest-50 p-4 ring-1 ring-harvest-300">
                <BadgePercent className="mt-0.5 size-6 shrink-0 text-harvest-600" />
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-harvest-700">
                    {offer.title}: save {formatINR(offer.discount_amount)} per unit
                  </p>
                  <p className="mt-0.5 text-stone-700">
                    Ends in <span className="font-bold tabular-nums">{formatTimeLeft(offerTimeLeft)}</span> (
                    {formatDate(offer.end_date)})
                    {offer.minimum_order_amount > 0 &&
                      `. Applies when your cart is worth ${formatINR(offer.minimum_order_amount)} or more before discounts`}
                    .
                  </p>
                </div>
              </div>
            )}

            <section className="mt-8">
              <h2 className="font-sans text-sm font-semibold tracking-wider text-stone-500 uppercase">Description</h2>
              <p className="mt-2 leading-relaxed whitespace-pre-line text-stone-700">
                {product.description?.trim() || "The seller has not added a description for this product."}
              </p>
            </section>

            <section className="mt-8 flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white">
                <Store className="size-6" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wider text-stone-500 uppercase">Sold by</p>
                <p className="truncate font-display text-lg font-semibold text-brand-950">{product.seller.name}</p>
                <p className="text-xs text-stone-500">Listed on {formatDate(product.created_at)}</p>
              </div>
            </section>

            <dl className="mt-4 grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
                <dt className="text-xs font-semibold tracking-wider text-stone-500 uppercase">Available stock</dt>
                <dd className="mt-1 text-xl font-bold text-stone-900 tabular-nums">
                  {product.stock} <span className="text-sm font-medium text-stone-500">{product.stock === 1 ? "unit" : "units"}</span>
                </dd>
              </div>
              <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
                <dt className="text-xs font-semibold tracking-wider text-stone-500 uppercase">In your cart</dt>
                <dd className="mt-1 text-xl font-bold text-stone-900 tabular-nums">
                  {inCart} <span className="text-sm font-medium text-stone-500">{inCart === 1 ? "unit" : "units"}</span>
                </dd>
              </div>
            </dl>

            <div className="mt-8 border-t border-stone-200 pt-8">
              {soldOut ? (
                <p className="rounded-2xl bg-red-50 px-5 py-4 text-sm font-medium text-red-700 ring-1 ring-red-200">
                  This product is out of stock right now. Please check back later.
                </p>
              ) : canAdd === 0 ? (
                <div className="rounded-2xl bg-harvest-50 px-5 py-4 ring-1 ring-harvest-300">
                  <p className="text-sm font-medium text-harvest-700">All available units are already in your cart.</p>
                  <Link to="/cart" className="btn btn-primary mt-3">
                    <ShoppingCart className="size-4" /> Go to cart
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <p className="label">Quantity</p>
                      <QuantitySelector value={Math.min(quantity, canAdd)} onChange={setQuantity} max={canAdd} disabled={adding} />
                    </div>
                    <div className="ml-auto text-right">
                      <p className="text-sm text-stone-500">Subtotal</p>
                      <p className="text-2xl font-bold text-stone-900 tabular-nums">
                        {formatINR(Math.round(unitPrice * 100) * Math.min(quantity, canAdd) / 100)}
                      </p>
                    </div>
                  </div>
                  <button type="button" onClick={handleAdd} disabled={adding} className="btn btn-primary btn-lg mt-5 w-full">
                    {adding ? <Spinner /> : <ShoppingCart className="size-5" />}
                    {adding ? "Adding…" : "Add to Cart"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-16 border-t border-stone-200 pt-12">
            <h2 className="mb-6 text-2xl font-semibold sm:text-3xl">More in {product.category.name}</h2>
            <ProductGrid products={related} />
          </section>
        )}
      </div>
    </>
  );
}
