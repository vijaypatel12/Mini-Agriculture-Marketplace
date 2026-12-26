import { formatINR } from "./format";

/** Offers ending within this long are shown as limited-time deals. */
export const LIMITED_TIME_MS = 3 * 24 * 60 * 60 * 1000;

/** "10% off" or "₹50 off". Works for offers and for a product's `offer`. */
export function discountLabel(offer) {
  return offer.discount_type === "percentage"
    ? `${Number(offer.discount_value)}% off`
    : `${formatINR(offer.discount_value)} off`;
}

/** What an offer from /offers/active applies to. */
export function targetLabel(offer) {
  if (offer.product) return offer.product.name;
  if (offer.category) return `All ${offer.category.name}`;
  return "All products";
}

const pad = (value) => String(value).padStart(2, "0");

/** 93784000 → "1d 02:03:04"; under a day → "02:03:04". */
export function formatTimeLeft(milliseconds) {
  const total = Math.max(Math.floor(milliseconds / 1000), 0);
  const days = Math.floor(total / 86400);
  const clock = `${pad(Math.floor((total % 86400) / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  return days > 0 ? `${days}d ${clock}` : clock;
}

export function formatDateTime(value) {
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
