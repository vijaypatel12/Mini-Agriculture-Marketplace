import { Phone } from "lucide-react";
import { addressLines, addressType } from "../utils/address";

export function AddressTypeBadge({ type }) {
  const { label, icon: Icon } = addressType(type);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
      <Icon className="size-3.5" /> {label}
    </span>
  );
}

export function DefaultBadge() {
  return (
    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-600/20 ring-inset">
      Default
    </span>
  );
}

/** Name, badges, address lines and phone of one saved address. */
export default function AddressDetails({ address, showDefault = true }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold break-words text-stone-900">{address.full_name}</p>
        <AddressTypeBadge type={address.address_type} />
        {showDefault && address.is_default && <DefaultBadge />}
      </div>
      <p className="mt-2 text-sm leading-relaxed break-words text-stone-700">
        {addressLines(address).map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </p>
      <p className="mt-2 flex items-center gap-1.5 text-sm text-stone-600 tabular-nums">
        <Phone className="size-3.5 shrink-0" /> +91 {address.phone}
      </p>
    </div>
  );
}
