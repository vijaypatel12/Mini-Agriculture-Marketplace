const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

export const formatINR = (amount) => rupees.format(Number(amount) || 0);
export const formatCompact = (amount) => compact.format(Number(amount) || 0);

export const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const formatDateTime = (value) =>
  new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

const STATUS_LABELS = {
  pending: "Order Placed",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
export const ORDER_STATUSES = Object.keys(STATUS_LABELS);
export const statusLabel = (status) => STATUS_LABELS[status] ?? status;

export const orderItemCount = (order) =>
  order.sellers.reduce((sum, group) => sum + group.items.reduce((n, item) => n + item.quantity, 0), 0);
