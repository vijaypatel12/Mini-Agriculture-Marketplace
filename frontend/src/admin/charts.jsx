// Dashboard charts, drawn with plain elements (no chart library).
// One series each, so a single colour; values are in text ink, never the bar colour.
import { useState } from "react";

import { formatCompact, formatINR, plural, statusLabel } from "./format";

const SERIES = "#257de0";
const PLOT_HEIGHT = 176; // px

/** Smallest "round" number at or above the value, for the top of the axis. */
function niceCeiling(value) {
  if (value <= 0) return 1000;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((step) => step * power).find((step) => step >= value);
}

const dayLabel = (iso, options) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", options);

function ViewToggle({ view, onChange }) {
  return (
    <div className="flex rounded-lg border border-stone-200 p-0.5 text-xs font-medium">
      {["chart", "table"].map((option) => (
        <button
          key={option}
          onClick={() => onChange(option)}
          aria-pressed={view === option}
          className={`cursor-pointer rounded-md px-2.5 py-1 capitalize ${view === option ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

/** Revenue per day as columns; hover or focus a day for its exact figures. */
export function SalesChart({ sales }) {
  const [view, setView] = useState("chart");
  const [active, setActive] = useState(null);
  const top = niceCeiling(Math.max(...sales.map((day) => day.revenue)));
  const ticks = [top, top / 2, 0];
  const total = sales.reduce((sum, day) => sum + day.revenue, 0);
  const orders = sales.reduce((sum, day) => sum + day.orders, 0);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">Sales overview</h2>
          <p className="mt-0.5 text-xs text-stone-500">
            Revenue per day, last {sales.length} days · {formatINR(total)} from {plural(orders, "order")} (cancelled orders excluded)
          </p>
        </div>
        <ViewToggle view={view} onChange={setView} />
      </div>

      {view === "table" ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs text-stone-500">
              <tr>
                <th className="py-1.5 font-medium">Day</th>
                <th className="py-1.5 text-right font-medium">Orders</th>
                <th className="py-1.5 text-right font-medium">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {[...sales].reverse().map((day) => (
                <tr key={day.day}>
                  <td className="py-1.5">{dayLabel(day.day, { day: "numeric", month: "short", weekday: "short" })}</td>
                  <td className="py-1.5 text-right">{day.orders}</td>
                  <td className="py-1.5 text-right">{formatINR(day.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2 pr-3">
          {/* y axis */}
          <div className="flex flex-col justify-between text-right text-[11px] text-stone-500 tabular-nums" style={{ height: PLOT_HEIGHT }}>
            {ticks.map((tick) => (
              <span key={tick} className="-translate-y-1/2 leading-none last:translate-y-1/2">
                {tick === 0 ? "₹0" : `₹${formatCompact(tick)}`}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height: PLOT_HEIGHT }} onMouseLeave={() => setActive(null)}>
              {/* gridlines */}
              <div className="absolute inset-x-0 top-0 border-t border-stone-200" />
              <div className="absolute inset-x-0 top-1/2 border-t border-stone-200" />
              <div className="absolute inset-x-0 bottom-0 border-t border-stone-400" />
              <div className="absolute inset-0 flex">
                {sales.map((day, index) => {
                  const height = Math.round((day.revenue / top) * PLOT_HEIGHT);
                  return (
                    <button
                      key={day.day}
                      type="button"
                      onMouseEnter={() => setActive(index)}
                      onFocus={() => setActive(index)}
                      onBlur={() => setActive(null)}
                      aria-label={`${dayLabel(day.day, { day: "numeric", month: "long" })}: ${formatINR(day.revenue)}, ${plural(day.orders, "order")}`}
                      className={`relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center outline-none ${active === index ? "bg-stone-100/80" : ""}`}
                    >
                      <span
                        className="w-3/5 max-w-6 rounded-t"
                        style={{ height: day.revenue > 0 ? Math.max(height, 2) : 0, background: SERIES }}
                      />
                    </button>
                  );
                })}
              </div>
              {active !== null && (
                <div
                  className="pointer-events-none absolute top-0 z-10 w-max -translate-x-1/2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs shadow-md"
                  style={{ left: `clamp(4.5rem, ${((active + 0.5) / sales.length) * 100}%, calc(100% - 4.5rem))` }}
                >
                  <p className="font-medium text-stone-900">{dayLabel(sales[active].day, { weekday: "short", day: "numeric", month: "short" })}</p>
                  <p className="text-stone-600">
                    {formatINR(sales[active].revenue)} · {plural(sales[active].orders, "order")}
                  </p>
                </div>
              )}
            </div>
            {/* x axis: every other day, so labels never collide */}
            <div className="mt-1.5 flex text-[11px] text-stone-500">
              {sales.map((day, index) => (
                <span key={day.day} className="min-w-0 flex-1 text-center whitespace-nowrap">
                  {/* every 2nd day; on narrow screens every 4th */}
                  {(sales.length - 1 - index) % 2 === 0 && (
                    <span className={(sales.length - 1 - index) % 4 === 0 ? "" : "hidden sm:inline"}>{dayLabel(day.day, { day: "numeric", month: "short" })}</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Number of orders in each status, as labelled horizontal bars. */
export function StatusChart({ counts }) {
  const max = Math.max(1, ...counts.map((entry) => entry.count));
  const total = counts.reduce((sum, entry) => sum + entry.count, 0);
  return (
    <div>
      <h2 className="text-sm font-semibold text-stone-900">Order status overview</h2>
      <p className="mt-0.5 mb-4 text-xs text-stone-500">{plural(total, "order")} in total</p>
      <ul className="space-y-3">
        {counts.map(({ status, count }) => (
          <li key={status} className="flex items-center gap-3 text-sm" title={`${statusLabel(status)}: ${plural(count, "order")}`}>
            <span className="w-28 shrink-0 text-stone-600">{statusLabel(status)}</span>
            <span className="flex min-w-0 flex-1 items-center gap-2 border-l border-stone-400">
              <span className="h-4 rounded-r" style={{ width: `${(count / max) * 85}%`, background: SERIES }} />
              <span className="font-medium text-stone-900 tabular-nums">{count}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
