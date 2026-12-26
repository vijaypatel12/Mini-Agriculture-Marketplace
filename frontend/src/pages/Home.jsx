import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Boxes, PackageCheck, ReceiptIndianRupee, Store, Tags, Users } from "lucide-react";
import { EmptyState, ErrorState } from "../components/Feedback";
import HomeOffers from "../components/HomeOffers";
import ProductGrid from "../components/ProductGrid";
import ProductImage from "../components/ProductImage";
import SearchBar from "../components/SearchBar";
import { useAuth } from "../context/AuthContext";
import { catalogApi, getErrorMessage, productApi } from "../services/api";
import { categoryStyle } from "../utils/categories";
import { formatINR } from "../utils/format";

const SECTION_SIZE = 4;

const REASONS = [
  {
    icon: Store,
    title: "Every seller, one cart",
    text: "Order from several sellers at once. Your cart and orders are grouped seller by seller, so you always know who supplies what.",
  },
  {
    icon: ReceiptIndianRupee,
    title: "No surprises at checkout",
    text: "Subtotal, 18% GST and the final payable amount are shown before you place the order.",
  },
  {
    icon: Boxes,
    title: "Live stock levels",
    text: "Each product shows how many units are available right now, and you can never order more than a seller has.",
  },
  {
    icon: PackageCheck,
    title: "Track every order",
    text: "Follow each order from placed to packed, shipped, out for delivery and delivered.",
  },
];

function SectionHeading({ eyebrow, title, subtitle, link }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">{title}</h2>
        {subtitle && <p className="mt-2 max-w-xl text-stone-600">{subtitle}</p>}
      </div>
      {link && (
        <Link to={link.to} className="group inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900">
          {link.label}
          <ArrowRight className="size-4 transition group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

function HeroStat({ icon: Icon, value, label }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-11 items-center justify-center rounded-xl bg-white/10 text-harvest-300">
        <Icon className="size-5" />
      </span>
      <div>
        <p className="text-2xl leading-none font-bold text-white tabular-nums">{value ?? "–"}</p>
        <p className="mt-1 text-xs font-medium tracking-wide text-brand-200 uppercase">{label}</p>
      </div>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const [products, categories, sellers] = await Promise.all([
        productApi.list({ limit: 100 }, { signal }),
        catalogApi.categories({ signal }),
        catalogApi.sellers({ signal }),
      ]);
      setData({ products: products.items, productCount: products.total, categories, sellers });
    } catch (err) {
      if (signal?.aborted) return;
      setError(getErrorMessage(err, "Could not load products."));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // The API has no "featured" flag, so: featured = newest listings,
  // popular = products that can be ordered right now, largest stock first.
  const { featured, popular, categoryCounts } = useMemo(() => {
    const products = data?.products ?? [];
    const newest = [...products].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const featuredList = newest.slice(0, SECTION_SIZE);
    const featuredIds = new Set(featuredList.map((product) => product.id));

    const inStock = products.filter((product) => product.stock > 0).sort((a, b) => b.stock - a.stock);
    const others = inStock.filter((product) => !featuredIds.has(product.id));
    const popularList = (others.length >= SECTION_SIZE ? others : [...others, ...inStock.filter((p) => featuredIds.has(p.id))]).slice(0, SECTION_SIZE);

    const counts = {};
    products.forEach((product) => {
      counts[product.category.id] = (counts[product.category.id] ?? 0) + 1;
    });
    return { featured: featuredList, popular: popularList, categoryCounts: counts };
  }, [data]);

  const spotlight = featured.find((product) => product.stock > 0) ?? featured[0];
  const hasProducts = (data?.products.length ?? 0) > 0;

  return (
    <>
      {/* Hero */}
      <section className="hero-surface relative overflow-hidden">
        <div aria-hidden="true" className="hero-hatch absolute inset-0" />

        <div className="container-page relative grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:py-28">
          <div className="animate-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-[0.16em] text-harvest-300 uppercase ring-1 ring-white/15">
              Agriculture marketplace
            </p>
            <h1 className="mt-6 text-4xl leading-[1.08] font-semibold text-white sm:text-5xl lg:text-6xl">
              Everything your farm needs, <span className="text-harvest-300 italic">from seed to harvest.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-brand-100">
              Buy seeds, fertilizers and farm supplies directly from sellers. See live stock and the full
              price with GST before you order.
            </p>

            <SearchBar size="lg" className="mt-8 max-w-xl" />

            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/products" className="btn btn-accent btn-lg">
                Shop all products <ArrowRight className="size-4.5" />
              </Link>
              {!user && (
                <Link to="/register" className="btn btn-lg bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20">
                  Create free account
                </Link>
              )}
            </div>

            <div className="mt-12 flex flex-wrap gap-x-10 gap-y-5 border-t border-white/15 pt-8">
              <HeroStat icon={Boxes} value={data?.productCount} label="Products" />
              <HeroStat icon={Tags} value={data?.categories.length} label="Categories" />
              <HeroStat icon={Users} value={data?.sellers.length} label="Sellers" />
            </div>
          </div>

          {/* Spotlight: the newest product that can be ordered */}
          <div className="relative hidden animate-fade-up [animation-delay:150ms] lg:block">
            <div aria-hidden="true" className="absolute -inset-4 rotate-3 rounded-[2.5rem] bg-white/5 ring-1 ring-white/10" />
            {spotlight ? (
              <Link
                to={`/products/${spotlight.id}`}
                className="group relative block overflow-hidden rounded-[2rem] bg-white shadow-2xl transition duration-300 hover:-translate-y-1"
              >
                <div className="aspect-[5/4] overflow-hidden">
                  <ProductImage
                    product={spotlight}
                    className="size-full transition duration-500 group-hover:scale-105"
                    iconClassName="size-24"
                  />
                </div>
                <div className="flex items-end justify-between gap-4 p-6">
                  <div className="min-w-0">
                    <p className="eyebrow">Just listed · {spotlight.category.name}</p>
                    <p className="mt-1.5 truncate font-display text-2xl font-semibold text-brand-950">{spotlight.name}</p>
                    <p className="mt-1 truncate text-sm text-stone-500">Sold by {spotlight.seller.name}</p>
                  </div>
                  <p className="shrink-0 text-2xl font-bold text-brand-800 tabular-nums">{formatINR(spotlight.price)}</p>
                </div>
              </Link>
            ) : (
              <div className="relative aspect-square rounded-[2rem] bg-white/10 ring-1 ring-white/15">
                {loading && <div className="size-full animate-pulse rounded-[2rem] bg-white/10" />}
              </div>
            )}
          </div>
        </div>
      </section>

      <HomeOffers />

      {error ? (
        <div className="container-page py-16">
          <ErrorState message={error} onRetry={() => load()} />
        </div>
      ) : (
        <>
          {/* Categories */}
          <section className="container-page py-16 sm:py-20">
            <SectionHeading
              eyebrow="Browse"
              title="Shop by category"
              subtitle="Jump straight to what you need."
              link={{ to: "/products", label: "View all products" }}
            />
            {loading ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                  <div key={index} className="skeleton h-36 rounded-2xl" />
                ))}
              </div>
            ) : data.categories.length === 0 ? (
              <EmptyState icon={Tags} title="No categories yet" message="Categories will appear here once the store adds them." />
            ) : (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {data.categories.map((category) => {
                  const { icon: Icon, tile } = categoryStyle(category.name);
                  const count = categoryCounts[category.id] ?? 0;
                  return (
                    <Link
                      key={category.id}
                      to={`/products?category=${category.id}`}
                      className="group card flex flex-col gap-4 p-5 transition duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-lg sm:flex-row sm:items-center"
                    >
                      <span className={`flex size-14 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br ${tile}`}>
                        <Icon className="size-7" strokeWidth={1.6} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-lg font-semibold text-brand-950">{category.name}</span>
                        <span className="text-sm text-stone-500">
                          {count} {count === 1 ? "product" : "products"}
                        </span>
                      </span>
                      <ArrowRight className="hidden size-5 text-stone-300 transition group-hover:translate-x-1 group-hover:text-brand-600 sm:block" />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Featured */}
          <section className="bg-sand/70 py-16 sm:py-20">
            <div className="container-page">
              <SectionHeading
                eyebrow="Featured"
                title="Featured products"
                subtitle="The newest listings on the marketplace."
                link={{ to: "/products", label: "See everything" }}
              />
              {!loading && !hasProducts ? (
                <EmptyState icon={Boxes} title="No products listed yet" message="Check back soon. New products will show up here as sellers add them." />
              ) : (
                <ProductGrid products={featured} loading={loading} />
              )}
            </div>
          </section>

          {/* Popular */}
          {(loading || popular.length > 0) && (
            <section className="container-page py-16 sm:py-20">
              <SectionHeading
                eyebrow="Popular"
                title="Popular products"
                subtitle="Well stocked and ready to order today."
                link={{ to: "/products?stock=in", label: "All in-stock products" }}
              />
              <ProductGrid products={popular} loading={loading} />
            </section>
          )}
        </>
      )}

      {/* Why choose us */}
      <section className="border-y border-stone-200/80 bg-white py-16 sm:py-20">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">Why choose us</p>
            <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">Built for the way farmers buy</h2>
            <p className="mt-3 text-stone-600">Clear prices, honest stock and one place to keep track of every order.</p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {REASONS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-cream p-6 ring-1 ring-stone-200/80 transition duration-300 hover:-translate-y-1 hover:shadow-lg">
                <span className="flex size-12 items-center justify-center rounded-xl bg-brand-700 text-white">
                  <Icon className="size-6" strokeWidth={1.8} />
                </span>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section className="container-page py-16 sm:py-20">
        <div className="hero-surface relative overflow-hidden rounded-3xl px-6 py-12 text-center sm:px-12 sm:py-16">
          <div className="relative">
            <h2 className="text-3xl font-semibold text-white sm:text-4xl">Ready for the next season?</h2>
            <p className="mx-auto mt-3 max-w-xl text-brand-100">
              {user
                ? "Pick up where you left off. Your cart and orders are saved to your account."
                : "Create an account to save your cart, check out and track your orders."}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/products" className="btn btn-accent btn-lg">
                Browse products
              </Link>
              <Link
                to={user ? "/orders" : "/register"}
                className="btn btn-lg bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20"
              >
                {user ? "View my orders" : "Create account"}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
