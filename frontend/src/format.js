export const GST_RATE_LABEL = "18%"; // display only; the backend calculates the amount

/** ₹1,534 for whole rupees, ₹99.50 when there are paise. */
export function formatINR(amount) {
  const value = Number(amount);
  const digits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatDate(iso) {
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}
