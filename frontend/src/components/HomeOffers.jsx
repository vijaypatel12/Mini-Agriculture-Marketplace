import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { offerApi, productApi } from "../services/api";
import OfferCard from "./OfferCard";
import ProductGrid from "./ProductGrid";

/** Home page section: current offers and a few discounted products. Hidden when nothing is on offer. */
export default function HomeOffers() {
  const [data, setData] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const config = { signal: controller.signal };
    Promise.all([offerApi.active(config), productApi.list({ on_offer: true, limit: 8 }, config)])
      .then(([offers, products]) =>
        setData({ offers, products: products.items.filter((product) => product.offer && product.stock > 0).slice(0, 4) }),
      )
      .catch(() => {}); // the rest of the home page works without this section
    return () => controller.abort();
  }, [reloadKey]);

  if (!data || data.offers.length === 0) return null;

  return (
    <section className="border-b border-stone-200/80 bg-white py-16 sm:py-20">
      <div className="container-page">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Special offers</p>
            <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Deals running right now</h2>
            <p className="mt-2 max-w-xl text-stone-600">Limited-time prices. The discount is applied automatically in your cart.</p>
          </div>
          <Link to="/offers" className="group inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900">
            All offers &amp; deals
            <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.offers.slice(0, 3).map((offer) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              onExpire={reload}
              action={
                <Link to={`/offers?offer=${offer.id}`} className="btn btn-outline w-full">
                  View products <ArrowRight className="size-4" />
                </Link>
              }
            />
          ))}
        </div>

        {data.products.length > 0 && (
          <div className="mt-10">
            <ProductGrid products={data.products} />
          </div>
        )}
      </div>
    </section>
  );
}
