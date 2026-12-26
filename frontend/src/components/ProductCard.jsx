import { useState } from "react";
import { Link } from "react-router-dom";
import { Clock, ShoppingCart, Store } from "lucide-react";
import { useCart } from "../context/CartContext";
import { formatINR } from "../utils/format";
import { formatTimeLeft } from "../utils/offers";
import { useTimeLeft } from "./Countdown";
import { Spinner } from "./Feedback";
import ProductImage from "./ProductImage";
import ProductPrice from "./ProductPrice";
import StockBadge from "./StockBadge";

export default function ProductCard({ product }) {
  const { addItem } = useCart();
  const [adding, setAdding] = useState(false);
  const soldOut = product.stock === 0;
  // The offer disappears from the card the moment its countdown reaches zero.
  const timeLeft = useTimeLeft(product.offer?.end_date);
  const offer = timeLeft > 0 ? product.offer : null;
  const detailsPath = `/products/${product.id}`;

  const handleAdd = async () => {
    setAdding(true);
    await addItem(product, 1);
    setAdding(false);
  };

  return (
    <article className="group card flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-xl">
      <Link to={detailsPath} className="relative block aspect-[4/3] overflow-hidden bg-sand" tabIndex={-1} aria-hidden="true">
        <ProductImage
          product={product}
          className={`size-full transition duration-500 group-hover:scale-105 ${soldOut ? "opacity-60 grayscale" : ""}`}
        />
        <span className="absolute top-3 left-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-brand-800 shadow-sm">
          {product.category.name}
        </span>
        {offer && (
          <span className="absolute top-3 right-3 rounded-full bg-harvest-400 px-3 py-1 text-xs font-bold text-brand-950 shadow-sm">
            {offer.discount_percent}% off
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="text-lg leading-snug font-semibold">
          <Link to={detailsPath} className="transition hover:text-brand-700">
            {product.name}
          </Link>
        </h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-stone-500">
          <Store className="size-3.5 shrink-0" />
          <span className="truncate">Sold by {product.seller.name}</span>
        </p>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
          <ProductPrice price={product.price} offer={offer} />
          <StockBadge stock={product.stock} />
        </div>
        {offer && (
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-xs font-medium text-harvest-700">
            <Clock className="size-3.5 shrink-0" />
            <span>
              Ends in <span className="font-bold tabular-nums">{formatTimeLeft(timeLeft)}</span>
            </span>
            {offer.minimum_order_amount > 0 && <span>· on orders of {formatINR(offer.minimum_order_amount)}+</span>}
          </p>
        )}

        <button
          type="button"
          onClick={handleAdd}
          disabled={soldOut || adding}
          className={`btn mt-4 w-full ${soldOut ? "bg-stone-100 text-stone-500" : "btn-primary"}`}
        >
          {adding ? <Spinner className="size-4" /> : <ShoppingCart className="size-4" />}
          {soldOut ? "Out of stock" : adding ? "Adding…" : "Add to Cart"}
        </button>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card overflow-hidden" aria-hidden="true">
      <div className="skeleton aspect-[4/3] rounded-none" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-5 w-3/4" />
        <div className="skeleton h-4 w-1/2" />
        <div className="flex justify-between pt-2">
          <div className="skeleton h-7 w-20" />
          <div className="skeleton h-6 w-24 rounded-full" />
        </div>
        <div className="skeleton h-10 w-full rounded-full" />
      </div>
    </div>
  );
}
