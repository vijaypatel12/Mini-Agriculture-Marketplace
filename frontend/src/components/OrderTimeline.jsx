import { Check } from "lucide-react";
import { formatDate, formatTime } from "../utils/format";
import { STATUSES } from "./OrderStatus";

const DOT = {
  done: "bg-brand-600 text-white",
  current: "bg-harvest-400 text-brand-950 ring-harvest-100",
  upcoming: "bg-stone-200 text-stone-500",
  cancelled: "bg-red-600 text-white ring-red-100",
};

/**
 * The steps exactly as the backend sent them ({ status, label, state, updated_at, description }).
 * Vertical on phones, horizontal from the `lg` breakpoint.
 */
export default function OrderTimeline({ steps }) {
  return (
    <ol className="flex flex-col lg:flex-row" aria-label="Order progress">
      {steps.map((step, index) => {
        const Icon = step.state === "done" ? Check : STATUSES[step.status]?.icon ?? Check;
        const next = steps[index + 1];
        const upcoming = step.state === "upcoming";
        return (
          <li
            key={step.status}
            data-state={step.state}
            aria-current={step.state === "current" ? "step" : undefined}
            className="relative flex min-w-0 flex-1 gap-4 pb-7 last:pb-0 lg:flex-col lg:items-center lg:gap-3 lg:pb-0 lg:text-center"
          >
            {next && (
              <span
                aria-hidden="true"
                className={`absolute top-10 bottom-0 left-5 w-0.5 -translate-x-1/2 lg:top-5 lg:bottom-auto lg:left-1/2 lg:h-0.5 lg:w-full lg:translate-x-0 lg:-translate-y-1/2 ${
                  next.state === "upcoming" ? "bg-stone-200" : next.state === "cancelled" ? "bg-red-300" : "bg-brand-600"
                }`}
              />
            )}
            <span className={`relative flex size-10 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${DOT[step.state]}`}>
              <Icon className="size-5" />
            </span>
            <div className="min-w-0 pt-1.5 lg:px-2 lg:pt-0">
              <p className={`text-sm font-semibold ${upcoming ? "text-stone-500" : step.state === "cancelled" ? "text-red-700" : "text-stone-900"}`}>
                {step.label}
                {upcoming && <span className="sr-only"> (not yet)</span>}
              </p>
              {step.updated_at && (
                <p className="mt-0.5 text-xs text-stone-500">
                  {formatDate(step.updated_at)}, {formatTime(step.updated_at)}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
