import { CalendarClock, Clock, Tag, Wallet } from "lucide-react";
import { formatINR } from "../utils/format";
import { discountLabel, formatDateTime, LIMITED_TIME_MS, targetLabel } from "../utils/offers";
import Countdown from "./Countdown";

/** One active offer. `action` is the button or link shown at the bottom. */
export default function OfferCard({ offer, selected = false, onExpire, action }) {
  const limited = new Date(offer.end_date).getTime() - Date.now() <= LIMITED_TIME_MS;

  return (
    <article
      className={`card relative flex h-full flex-col overflow-hidden transition duration-300 hover:shadow-lg ${
        selected ? "border-brand-600 ring-2 ring-brand-600/25" : ""
      }`}
    >
      <div className="hero-surface relative px-5 py-5 text-white">
        <div aria-hidden="true" className="hero-hatch absolute inset-0" />
        <div className="relative flex items-start justify-between gap-3">
          <p className="font-display text-3xl leading-none font-semibold text-harvest-300">{discountLabel(offer)}</p>
          {limited && (
            <span className="shrink-0 rounded-full bg-harvest-400 px-2.5 py-1 text-[11px] font-bold tracking-wide text-brand-950 uppercase">
              Limited time
            </span>
          )}
        </div>
        <h3 className="relative mt-3 text-xl leading-snug font-semibold text-white">{offer.title}</h3>
      </div>

      <div className="flex flex-1 flex-col p-5">
        {offer.description && <p className="line-clamp-3 text-sm text-stone-600">{offer.description}</p>}

        <ul className="mt-3 space-y-1.5 text-sm text-stone-700">
          <li className="flex items-center gap-2">
            <Tag className="size-4 shrink-0 text-brand-600" /> {targetLabel(offer)}
          </li>
          {(offer.minimum_order_amount > 0 || offer.maximum_discount != null) && (
            <li className="flex items-start gap-2">
              <Wallet className="mt-0.5 size-4 shrink-0 text-brand-600" />
              <span>
                {offer.minimum_order_amount > 0 && `On orders of ${formatINR(offer.minimum_order_amount)} or more`}
                {offer.minimum_order_amount > 0 && offer.maximum_discount != null && " · "}
                {offer.maximum_discount != null && `Up to ${formatINR(offer.maximum_discount)} off per unit`}
              </span>
            </li>
          )}
          <li className="flex items-center gap-2">
            <CalendarClock className="size-4 shrink-0 text-brand-600" /> Ends {formatDateTime(offer.end_date)}
          </li>
        </ul>

        <div className="mt-auto pt-4">
          <p
            className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
              limited ? "bg-harvest-50 text-harvest-700 ring-1 ring-harvest-300" : "bg-brand-50 text-brand-800"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <Clock className="size-4" /> Ends in
            </span>
            <Countdown endDate={offer.end_date} onExpire={onExpire} className="text-base" />
          </p>
          {action && <div className="mt-3">{action}</div>}
        </div>
      </div>
    </article>
  );
}
