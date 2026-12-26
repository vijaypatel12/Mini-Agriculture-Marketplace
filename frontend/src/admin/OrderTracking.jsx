import { useState } from "react";

import { errorMessage, orderApi } from "./api";
import { formatDateTime } from "./format";
import { useLoad } from "./hooks";
import { Field, Spinner, styles, useToast } from "./ui";

/** Tracking number, delivery estimate and status history of one order. */
export default function OrderTracking({ order, onChanged }) {
  const toast = useToast();
  const [number, setNumber] = useState(order.tracking_number ?? "");
  const [estimate, setEstimate] = useState(order.estimated_delivery ?? "");
  const [saving, setSaving] = useState(false);
  const { data, error } = useLoad((signal) => orderApi.tracking(order.id, signal), [order.id, order.status]);

  const closed = order.next_statuses.length === 0;
  const changes = {};
  if (number.trim() !== (order.tracking_number ?? "")) changes.tracking_number = number.trim() || null;
  if (estimate !== (order.estimated_delivery ?? "")) changes.estimated_delivery = estimate || null;

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      onChanged(await orderApi.update(order.id, changes));
      toast.success(`Tracking details of order #${order.id} saved`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <form onSubmit={save} className="mb-4 grid items-end gap-3 rounded-lg border border-stone-200 bg-stone-50 p-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Tracking number">
          <input className={styles.input} value={number} onChange={(event) => setNumber(event.target.value)} maxLength={50} placeholder="Not assigned" disabled={closed || saving} />
        </Field>
        <Field label="Estimated delivery">
          <input type="date" className={styles.input} value={estimate} onChange={(event) => setEstimate(event.target.value)} disabled={closed || saving} />
        </Field>
        <button className={styles.secondary} disabled={closed || saving || Object.keys(changes).length === 0}>
          {saving && <Spinner className="h-4 w-4" />}
          Save
        </button>
      </form>

      <p className="mb-2 text-sm font-semibold text-stone-900">Status history</p>
      {error ? (
        <p className="mb-4 text-sm text-red-700">{error}</p>
      ) : !data ? (
        <div className="mb-4">
          <Spinner />
        </div>
      ) : (
        <ol className="mb-4 divide-y divide-stone-100 rounded-lg border border-stone-200">
          {data.history.map((entry) => (
            <li key={entry.id} className="px-3 py-2 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3">
                <span className="font-medium text-stone-900">{entry.label}</span>
                <span className="text-stone-500">{formatDateTime(entry.updated_at)}</span>
              </div>
              <p className="break-words text-stone-600">{entry.description}</p>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
