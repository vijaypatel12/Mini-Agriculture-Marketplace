import { formatINR } from "../utils/format";

const SIZES = {
  md: { price: "text-2xl", original: "text-sm" },
  lg: { price: "text-4xl", original: "text-lg" },
};

/** A product's price. With an offer: the discounted price, the original struck through, and the saving. */
export default function ProductPrice({ price, offer, size = "md" }) {
  const styles = SIZES[size];
  if (!offer) {
    return <p className={`${styles.price} font-bold text-brand-800 tabular-nums`}>{formatINR(price)}</p>;
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className={`${styles.price} font-bold text-brand-800 tabular-nums`}>
        <span className="sr-only">Offer price </span>
        {formatINR(offer.discounted_price)}
      </span>
      <s className={`${styles.original} text-stone-400 tabular-nums`}>
        <span className="sr-only">Original price </span>
        {formatINR(price)}
      </s>
      <span className="rounded-full bg-harvest-100 px-2 py-0.5 text-xs font-bold text-harvest-700">
        {offer.discount_percent}% off
      </span>
    </p>
  );
}
