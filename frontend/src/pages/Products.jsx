import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PackageSearch, Search, SlidersHorizontal, X } from "lucide-react";
import { EmptyState, ErrorState } from "../components/Feedback";
import PageHeader from "../components/PageHeader";
import ProductGrid from "../components/ProductGrid";
import { catalogApi, getErrorMessage, productApi } from "../services/api";
import { pluralize } from "../utils/format";

const SORT_OPTIONS = [
  { value: "", label: "Newest first" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "name", label: "Name: A to Z" },
];

const SORTERS = {
  "": (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id,
  price_asc: (a, b) => a.price - b.price,
  price_desc: (a, b) => b.price - a.price,
  name: (a, b) => a.name.localeCompare(b.name),
};

const SEARCH_DELAY = 350;

function FilterGroup({ title, children }) {
  return (
    <fieldset>
      <legend className="mb-3 text-xs font-semibold tracking-[0.14em] text-stone-500 uppercase">{title}</legend>
      <div className="space-y-1">{children}</div>
    </fieldset>
  );
}

function RadioRow({ name, checked, onChange, label }) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
        checked ? "bg-brand-50 font-semibold text-brand-800" : "text-stone-700 hover:bg-stone-100"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-4 accent-brand-700" />
      <span className="flex-1 truncate">{label}</span>
    </label>
  );
}

function FilterChip({ label, onRemove }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove filter ${label}`}
      className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-stone-700 ring-1 ring-stone-300 transition hover:ring-brand-600"
    >
      {label} <X className="size-3" />
    </button>
  );
}

export default function Products() {
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const categoryId = params.get("category") ?? "";
  const sort = params.get("sort") in SORTERS ? params.get("sort") : "";
  const inStockOnly = params.get("stock") === "in";
  const onOffer = params.get("offer") === "1";

  const [searchInput, setSearchInput] = useState(search);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  /** Change one filter in the URL; an empty value removes it. */
  const setParam = useCallback(
    (key, value) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // Keep the box in step with the URL (e.g. after searching from the navbar).
  useEffect(() => setSearchInput(search), [search]);

  // Typing updates the URL after a short pause, which triggers the fetch below.
  useEffect(() => {
    const term = searchInput.trim();
    if (term === search) return undefined;
    const timer = setTimeout(() => setParam("search", term), SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [searchInput, search, setParam]);

  useEffect(() => {
    let active = true;
    catalogApi
      .categories()
      .then((list) => active && setCategories(list))
      .catch(() => {}); // the listing still works without the category list
    return () => {
      active = false;
    };
  }, []);

  // Search and category are filtered by the API. Sorting and the stock
  // filter are applied here, because the API has no parameters for them.
  useEffect(() => {
    let active = true;
    const query = {};
    if (search) query.search = search;
    if (/^\d+$/.test(categoryId)) query.category_id = categoryId;
    if (onOffer) query.on_offer = true;

    setLoading(true);
    setError("");
    productApi
      .listAll(query)
      .then((items) => {
        if (!active) return;
        setProducts(items);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err, "Could not load products."));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, categoryId, onOffer, reloadKey]);

  const visible = useMemo(() => {
    const list = inStockOnly ? products.filter((product) => product.stock > 0) : [...products];
    return list.sort(SORTERS[sort]);
  }, [products, inStockOnly, sort]);

  const activeCategory = categories.find((category) => String(category.id) === categoryId);
  const hasFilters = Boolean(search || categoryId || inStockOnly || onOffer);
  const activeCount = [search, categoryId, inStockOnly, onOffer].filter(Boolean).length;

  const clearSearch = () => {
    setSearchInput("");
    setParam("search", "");
  };

  const clearFilters = () => {
    setSearchInput("");
    setParams(sort ? { sort } : {}, { replace: true });
  };

  const filters = (
    <div className="space-y-7">
      <FilterGroup title="Category">
        <RadioRow name="category" label="All categories" checked={!categoryId} onChange={() => setParam("category", "")} />
        {categories.map((category) => (
          <RadioRow
            key={category.id}
            name="category"
            label={category.name}
            checked={String(category.id) === categoryId}
            onChange={() => setParam("category", String(category.id))}
          />
        ))}
      </FilterGroup>

      <FilterGroup title="Availability">
        <RadioRow name="stock" label="All products" checked={!inStockOnly} onChange={() => setParam("stock", "")} />
        <RadioRow name="stock" label="In stock only" checked={inStockOnly} onChange={() => setParam("stock", "in")} />
      </FilterGroup>

      <FilterGroup title="Offers">
        <RadioRow name="offer" label="All products" checked={!onOffer} onChange={() => setParam("offer", "")} />
        <RadioRow name="offer" label="On offer only" checked={onOffer} onChange={() => setParam("offer", "1")} />
      </FilterGroup>

      {hasFilters && (
        <button type="button" onClick={clearFilters} className="btn btn-outline w-full">
          <X className="size-4" /> Clear filters
        </button>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title={activeCategory ? activeCategory.name : "All products"}
        subtitle="Seeds, fertilizers and farm supplies from sellers across the marketplace."
        crumbs={activeCategory ? [{ label: "Products", to: "/products" }, { label: activeCategory.name }] : [{ label: "Products" }]}
      />

      <div className="container-page grid gap-8 py-8 lg:grid-cols-[16rem_1fr] lg:py-12">
        {/* Filters: sidebar on desktop, collapsible panel on smaller screens */}
        <aside className="hidden lg:block">
          <div className="card sticky top-24 p-5">{filters}</div>
        </aside>

        <div className="min-w-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-stone-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                maxLength={100}
                placeholder="Search by name or description"
                aria-label="Search products"
                className="input rounded-full py-3 pl-11"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setFiltersOpen((open) => !open)}
                aria-expanded={filtersOpen}
                className="btn btn-outline flex-1 py-3 lg:hidden"
              >
                <SlidersHorizontal className="size-4" /> Filters
                {activeCount > 0 && (
                  <span className="flex size-5 items-center justify-center rounded-full bg-brand-700 text-[11px] text-white">
                    {activeCount}
                  </span>
                )}
              </button>
              <label className="flex-1 sm:flex-none">
                <span className="sr-only">Sort products</span>
                <select
                  value={sort}
                  onChange={(event) => setParam("sort", event.target.value)}
                  className="input h-full cursor-pointer rounded-full py-3 pr-9 font-medium"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {filtersOpen && <div className="card mt-4 animate-fade-up p-5 [animation-duration:200ms] lg:hidden">{filters}</div>}

          <div className="my-5 flex flex-wrap items-center gap-2 text-sm text-stone-600" aria-live="polite">
            <span className="mr-1 font-medium">
              {loading ? "Loading products…" : error ? "" : `${pluralize(visible.length, "product")} found`}
            </span>
            {search && <FilterChip label={`“${search}”`} onRemove={clearSearch} />}
            {activeCategory && <FilterChip label={activeCategory.name} onRemove={() => setParam("category", "")} />}
            {inStockOnly && <FilterChip label="In stock" onRemove={() => setParam("stock", "")} />}
            {onOffer && <FilterChip label="On offer" onRemove={() => setParam("offer", "")} />}
          </div>

          {error ? (
            <ErrorState message={error} onRetry={() => setReloadKey((key) => key + 1)} />
          ) : !loading && visible.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No products match"
              message={
                hasFilters
                  ? "Try a different search term or remove a filter."
                  : "There are no products in the marketplace yet."
              }
              action={
                hasFilters && (
                  <button type="button" onClick={clearFilters} className="btn btn-primary">
                    Clear filters
                  </button>
                )
              }
            />
          ) : (
            <ProductGrid products={visible} loading={loading} skeletons={6} columns={3} />
          )}
        </div>
      </div>
    </>
  );
}
