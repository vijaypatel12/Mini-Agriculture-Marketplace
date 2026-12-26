import { Ban, CircleCheck, ClipboardCheck, Clock, PackageCheck, PackageOpen, Plane, Truck } from "lucide-react";

export const STATUSES = {
  pending: { label: "Order Placed", icon: ClipboardCheck, tone: "bg-harvest-50 text-harvest-700 ring-harvest-500/30" },
  confirmed: { label: "Confirmed", icon: CircleCheck, tone: "bg-sky-50 text-sky-700 ring-sky-600/20" },
  processing: { label: "Processing", icon: PackageOpen, tone: "bg-cyan-50 text-cyan-800 ring-cyan-600/20" },
  shipped: { label: "Shipped", icon: Plane, tone: "bg-indigo-50 text-indigo-700 ring-indigo-600/20" },
  out_for_delivery: { label: "Out for Delivery", icon: Truck, tone: "bg-violet-50 text-violet-700 ring-violet-600/20" },
  delivered: { label: "Delivered", icon: PackageCheck, tone: "bg-brand-50 text-brand-700 ring-brand-600/20" },
  cancelled: { label: "Cancelled", icon: Ban, tone: "bg-red-50 text-red-700 ring-red-600/20" },
};

export function StatusBadge({ status }) {
  const { label, icon: Icon, tone } = STATUSES[status] ?? { label: status, icon: Clock, tone: "bg-stone-100 text-stone-700 ring-stone-300" };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${tone}`}>
      <Icon className="size-3.5" /> {label}
    </span>
  );
}
