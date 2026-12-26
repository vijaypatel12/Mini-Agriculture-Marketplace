import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { categoryApi, errorMessage, offerApi, productApi } from "../api";
import { formatDateTime, formatINR, plural } from "../format";
import { useLoad } from "../hooks";
import { Badge, ConfirmDialog, DataTable, Field, Modal, PageHeader, Select, Spinner, styles, useToast } from "../ui";

const COLUMNS = [
  { label: "Offer" },
  { label: "Discount" },
  { label: "Applies to" },
  { label: "Runs" },
  { label: "Status" },
  { label: "Active" },
  { label: "Actions", right: true },
];

const STATUS = {
  active: { tone: "green", label: "Active" },
  scheduled: { tone: "blue", label: "Scheduled" },
  expired: { tone: "gray", label: "Expired" },
  inactive: { tone: "amber", label: "Switched off" },
};

const discountLabel = (offer) =>
  offer.discount_type === "percentage" ? `${Number(offer.discount_value)}%` : formatINR(offer.discount_value);

const targetLabel = (offer) => offer.product?.name ?? (offer.category ? `Category: ${offer.category.name}` : "All products");

// <input type="datetime-local"> works in the admin's own time zone; the API uses UTC.
const toLocalInput = (iso) => {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocalInput = (value) => new Date(value).toISOString();

/** Exactly the fields the API accepts, from an offer it returned. */
const toPayload = (offer) => ({
  title: offer.title,
  description: offer.description,
  discount_type: offer.discount_type,
  discount_value: offer.discount_value,
  product_id: offer.product_id,
  category_id: offer.category_id,
  minimum_order_amount: offer.minimum_order_amount,
  maximum_discount: offer.maximum_discount,
  start_date: offer.start_date,
  end_date: offer.end_date,
  is_active: offer.is_active,
});

function OfferForm({ offer, onClose, onSaved }) {
  const toast = useToast();
  const products = useLoad((signal) => productApi.list({ limit: 100 }, signal), []);
  const categories = useLoad((signal) => categoryApi.list(signal), []);
  const [form, setForm] = useState(() => ({
    title: offer?.title ?? "",
    description: offer?.description ?? "",
    discount_type: offer?.discount_type ?? "percentage",
    discount_value: offer ? String(offer.discount_value) : "",
    target: offer?.product_id ? "product" : offer?.category_id ? "category" : "all",
    product_id: offer?.product_id ? String(offer.product_id) : "",
    category_id: offer?.category_id ? String(offer.category_id) : "",
    minimum_order_amount: offer?.minimum_order_amount ? String(offer.minimum_order_amount) : "",
    maximum_discount: offer?.maximum_discount != null ? String(offer.maximum_discount) : "",
    start_date: toLocalInput(offer?.start_date ?? new Date().toISOString()),
    end_date: offer ? toLocalInput(offer.end_date) : "",
    is_active: offer?.is_active ?? true,
  }));
  const [busy, setBusy] = useState(false);
  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const percentage = form.discount_type === "percentage";

  const submit = async (event) => {
    event.preventDefault();
    if (new Date(form.end_date) <= new Date(form.start_date)) {
      toast.error("The end date must be after the start date.");
      return;
    }
    setBusy(true);
    // The server validates everything again and works out all discounted prices.
    const payload = {
      title: form.title,
      description: form.description,
      discount_type: form.discount_type,
      discount_value: form.discount_value,
      product_id: form.target === "product" ? Number(form.product_id) : null,
      category_id: form.target === "category" ? Number(form.category_id) : null,
      minimum_order_amount: form.minimum_order_amount || 0,
      maximum_discount: percentage && form.maximum_discount ? form.maximum_discount : null,
      start_date: fromLocalInput(form.start_date),
      end_date: fromLocalInput(form.end_date),
      is_active: form.is_active,
    };
    try {
      if (offer) await offerApi.update(offer.id, payload);
      else await offerApi.create(payload);
      toast.success(offer ? "Offer updated" : "Offer created");
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={offer ? "Edit offer" : "New offer"}
      onClose={onClose}
      busy={busy}
      size="max-w-2xl"
      footer={
        <>
          <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="offer-form" className={styles.primary} disabled={busy}>
            {busy && <Spinner className="h-4 w-4 text-white" />}
            {offer ? "Save changes" : "Create offer"}
          </button>
        </>
      }
    >
      <form id="offer-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          <input required maxLength={150} value={form.title} onChange={set("title")} className={styles.input} autoFocus />
        </Field>
        <Field label="Description" hint="Optional. Shown to customers on the offer." className="sm:col-span-2">
          <textarea rows={2} maxLength={1000} value={form.description} onChange={set("description")} className={styles.input} />
        </Field>

        <Field label="Discount type">
          <select value={form.discount_type} onChange={set("discount_type")} className={styles.input}>
            <option value="percentage">Percentage of the price</option>
            <option value="fixed">Fixed amount per unit (₹)</option>
          </select>
        </Field>
        <Field label={percentage ? "Discount (%)" : "Discount per unit (₹)"} hint={percentage ? "More than 0, less than 100." : "Must be less than the product's price."}>
          <input
            required
            type="number"
            inputMode="decimal"
            min="0.01"
            max={percentage ? "99.99" : "10000000"}
            step="0.01"
            value={form.discount_value}
            onChange={set("discount_value")}
            className={styles.input}
          />
        </Field>

        <Field label="Applies to">
          <select value={form.target} onChange={set("target")} className={styles.input}>
            <option value="all">All products</option>
            <option value="category">One category</option>
            <option value="product">One product</option>
          </select>
        </Field>
        {form.target === "product" && (
          <Field label="Product">
            <select required value={form.product_id} onChange={set("product_id")} className={styles.input}>
              <option value="">{products.data ? "Choose a product" : "Loading…"}</option>
              {/* Keep the current product selectable even if it is not among the first 100. */}
              {offer?.product && !products.data?.items.some((item) => item.id === offer.product.id) && (
                <option value={offer.product.id}>{offer.product.name}</option>
              )}
              {products.data?.items.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} ({formatINR(product.price)})
                </option>
              ))}
            </select>
          </Field>
        )}
        {form.target === "category" && (
          <Field label="Category">
            <select required value={form.category_id} onChange={set("category_id")} className={styles.input}>
              <option value="">{categories.data ? "Choose a category" : "Loading…"}</option>
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {form.target === "all" && <div className="hidden sm:block" />}

        <Field label="Minimum order amount (₹)" hint="Optional. The cart must reach this, before discounts, for the offer to apply.">
          <input type="number" inputMode="decimal" min="0" max="10000000" step="0.01" value={form.minimum_order_amount} onChange={set("minimum_order_amount")} className={styles.input} />
        </Field>
        <Field label="Maximum discount (₹)" hint={percentage ? "Optional. The most one unit can be reduced by." : "Only for percentage offers."}>
          <input
            type="number"
            inputMode="decimal"
            min="0.01"
            max="10000000"
            step="0.01"
            disabled={!percentage}
            value={percentage ? form.maximum_discount : ""}
            onChange={set("maximum_discount")}
            className={styles.input}
          />
        </Field>

        <Field label="Starts">
          <input required type="datetime-local" value={form.start_date} onChange={set("start_date")} className={styles.input} />
        </Field>
        <Field label="Ends" hint="Customers stop getting the discount at this moment.">
          <input required type="datetime-local" min={form.start_date} value={form.end_date} onChange={set("end_date")} className={styles.input} />
        </Field>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-stone-700 sm:col-span-2">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(event) => setForm((current) => ({ ...current, is_active: event.target.checked }))}
            className="h-4 w-4 accent-emerald-700"
          />
          Active. Customers see the offer between its start and end dates.
        </label>
      </form>
    </Modal>
  );
}

function ActiveSwitch({ offer, busy, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={offer.is_active}
      aria-label={`${offer.title}: active`}
      disabled={busy}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 cursor-pointer items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 ${
        offer.is_active ? "bg-emerald-600" : "bg-stone-300"
      }`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${offer.is_active ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

export default function Offers() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad((signal) => offerApi.list(signal), []);
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState(null); // an offer, or "new"
  const [deleting, setDeleting] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  const all = data ?? [];
  const items = status ? all.filter((offer) => offer.status === status) : all;

  const toggle = async (offer) => {
    setTogglingId(offer.id);
    try {
      await offerApi.update(offer.id, { ...toPayload(offer), is_active: !offer.is_active });
      toast.success(offer.is_active ? `${offer.title} switched off` : `${offer.title} switched on`);
      reload();
    } catch (failure) {
      toast.error(errorMessage(failure));
    }
    setTogglingId(null);
  };

  const remove = async () => {
    try {
      await offerApi.remove(deleting.id);
      toast.success(`${deleting.title} deleted`);
      reload();
    } catch (failure) {
      toast.error(errorMessage(failure));
    }
    setDeleting(null);
  };

  return (
    <>
      <PageHeader title="Offers" subtitle={`${plural(all.length, "offer")} · ${all.filter((offer) => offer.status === "active").length} running now`}>
        <button className={styles.primary} onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" />
          New offer
        </button>
      </PageHeader>

      <div className="mb-4 flex">
        <Select value={status} onChange={setStatus} label="Filter by status">
          <option value="">All statuses</option>
          {Object.entries(STATUS).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        columns={COLUMNS}
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={items.length === 0}
        empty={all.length ? "No offers with this status." : "No offers yet. Create the first one."}
      >
        {items.map((offer) => (
          <tr key={offer.id} className="hover:bg-stone-50">
            <td className={styles.td}>
              <p className="font-medium text-stone-900">{offer.title}</p>
              {offer.description && <p className="max-w-xs truncate text-xs text-stone-500">{offer.description}</p>}
            </td>
            <td className={styles.td}>
              <p className="font-medium text-stone-900 tabular-nums">{discountLabel(offer)} off</p>
              <p className="text-xs text-stone-500">
                {[
                  offer.maximum_discount != null && `max ${formatINR(offer.maximum_discount)} per unit`,
                  offer.minimum_order_amount > 0 && `orders from ${formatINR(offer.minimum_order_amount)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </td>
            <td className={styles.td}>{targetLabel(offer)}</td>
            <td className={`${styles.td} whitespace-nowrap`}>
              <p>{formatDateTime(offer.start_date)}</p>
              <p className="text-xs text-stone-500">to {formatDateTime(offer.end_date)}</p>
            </td>
            <td className={styles.td}>
              <Badge tone={STATUS[offer.status].tone}>{STATUS[offer.status].label}</Badge>
            </td>
            <td className={styles.td}>
              <ActiveSwitch offer={offer} busy={togglingId === offer.id} onToggle={() => toggle(offer)} />
            </td>
            <td className={`${styles.td} text-right`}>
              <div className="flex justify-end gap-1">
                <button className={styles.iconButton} onClick={() => setEditing(offer)} aria-label={`Edit ${offer.title}`}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button className={`${styles.iconButton} hover:bg-red-50 hover:text-red-600`} onClick={() => setDeleting(offer)} aria-label={`Delete ${offer.title}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </td>
          </tr>
        ))}
      </DataTable>

      {editing && (
        <OfferForm
          offer={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete offer"
          message={`Delete "${deleting.title}"? Customers lose this discount immediately. Orders already placed keep their prices.`}
          onConfirm={remove}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
