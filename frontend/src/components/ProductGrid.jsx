import ProductCard, { ProductCardSkeleton } from "./ProductCard";

const COLUMNS = {
  4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
  3: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
};

export default function ProductGrid({ products, loading = false, skeletons = 4, columns = 4 }) {
  return (
    <div className={`grid gap-5 sm:gap-6 ${COLUMNS[columns]}`} aria-busy={loading}>
      {loading
        ? Array.from({ length: skeletons }, (_, index) => <ProductCardSkeleton key={index} />)
        : products.map((product) => <ProductCard key={product.id} product={product} />)}
    </div>
  );
}
