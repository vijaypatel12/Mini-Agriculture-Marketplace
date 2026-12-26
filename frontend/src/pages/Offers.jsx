import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BadgePercent, PackageSearch } from "lucide-react";
import { EmptyState, ErrorState } from "../components/Feedback";
import OfferCard from "../components/OfferCard";
import PageHeader from "../components/PageHeader";
import ProductGrid from "../components/ProductGrid";
import { getErrorMessage, offerApi, productApi } from "../services/api";
import { pluralize } from "../utils/format";
import { discountLabel } from "../utils/offers";

function FilterButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
        active ? "bg-brand-700 text-white shadow-sm" : "bg-white text-stone-700 ring-1 ring-stone-300 hover:ring-brand-600"
      }`}
    >
      {children}
    </button>
  );
}

export default function Offers() {
  const [params, setParams] = useSearchParams();
  const selectedId = /^\d+$/.test(params.get("offer") ?? "") ? Number(params.get("offer")) : null;

  const [offers, setOffers] = useState(null);
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  // An offer running out changes which offers exist and every price below.
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const select = useCallback(
    (offerId) => setParams(offerId ? { offer: String(offerId) } : {}, { replace: true }),
    [setParams],
  );

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    offerApi
      .active({ signal: controller.signal })
      .then(setOffers)
      .catch((err) => {
        if (!controller.signal.aborted) setError(getErrorMessage(err, "Could not load the offers."));
      });
    return () => controller.abort();
  }, [reloadKey]);

  // The backend decides which products an offer covers and what they cost.
  useEffect(() => {
    let active = true;
    setLoadingProducts(true);
    productApi
      .listAll(selectedId ? { offer_id: selectedId } : { on_offer: true })
      .then((items) => {
        if (!active) return;
        setProducts(items.filter((product) => product.offer));
        setLoadingProducts(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err, "Could not load the products on offer."));
        setLoadingProducts(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, reloadKey]);

  const selected = offers?.find((offer) => offer.id === selectedId);

  // A link to an offer that has since ended falls back to all offers.
  useEffect(() => {
    if (offers && selectedId && !selected) select(null);
  }, [offers, selectedId, selected, select]);

  let body;
  if (error) {
    body = <ErrorState message={error} onRetry={reload} />;
  } else if (!offers) {
    body = (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading offers">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="skeleton h-72 rounded-2xl" />
        ))}
      </div>
    );
  } else if (offers.length === 0) {
    body = (
      <EmptyState
        icon={BadgePercent}
        title="No offers right now"
        message="There are no deals running at the moment. Check back soon."
        action={
          <Link to="/products" className="btn btn-primary">
            Browse all products
          </Link>
        }
      />
    );
  } else {
    body = (
      <>
        <section aria-labelledby="active-offers">
          <h2 id="active-offers" className="text-2xl font-semibold sm:text-3xl">
            {pluralize(offers.length, "active offer")}
          </h2>
          <p className="mt-1 text-stone-600">Discounts are applied automatically in your cart. Offers cannot be combined.</p>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                selected={offer.id === selectedId}
                onExpire={reload}
                action={
                  <button
                    type="button"
                    onClick={() => {
                      select(offer.id === selectedId ? null : offer.id);
                      document.getElementById("offer-products")?.scrollIntoView({ block: "start" });
                    }}
                    className={`btn w-full ${offer.id === selectedId ? "btn-primary" : "btn-outline"}`}
                  >
                    {offer.id === selectedId ? "Showing these products" : "View products"}
                  </button>
                }
              />
            ))}
          </div>
        </section>

        <section id="offer-products" aria-labelledby="offer-products-title" className="mt-14 scroll-mt-24">
          <h2 id="offer-products-title" className="text-2xl font-semibold sm:text-3xl">
            {selected ? `Products in “${selected.title}”` : "Products on offer"}
          </h2>

          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter products by offer">
            <FilterButton active={!selectedId} onClick={() => select(null)}>
              All offers
            </FilterButton>
            {offers.map((offer) => (
              <FilterButton key={offer.id} active={offer.id === selectedId} onClick={() => select(offer.id)}>
                {offer.title} · {discountLabel(offer)}
              </FilterButton>
            ))}
          </div>

          <p className="my-5 text-sm font-medium text-stone-600" aria-live="polite">
            {loadingProducts ? "Loading products…" : `${pluralize(products.length, "product")} found`}
          </p>

          {!loadingProducts && products.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No products in this offer yet"
              message="Products will appear here as soon as the offer covers any."
            />
          ) : (
            <ProductGrid products={products} loading={loadingProducts} />
          )}
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Offers & Deals"
        subtitle="Limited-time prices on seeds, fertilizers and farm supplies."
        crumbs={[{ label: "Offers & Deals" }]}
      />
      <div className="container-page py-8 lg:py-12">{body}</div>
    </>
  );
}
