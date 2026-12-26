import { Eye, Mail, MapPin, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { errorMessage, productApi, sellerApi } from "../api";
import { formatDate, formatINR, plural } from "../format";
import { useLoad } from "../hooks";
import { Badge, ConfirmDialog, DataTable, Field, Modal, PageHeader, ProductThumb, SearchInput, Spinner, StockBadge, styles, useToast } from "../ui";

const COLUMNS = [{ label: "Seller" }, { label: "Contact" }, { label: "Products", right: true }, { label: "Added" }, { label: "Actions", right: true }];

function SellerForm({ seller, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: seller?.name ?? "",
    email: seller?.email ?? "",
    phone: seller?.phone ?? "",
    address: seller?.address ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    // Empty contact fields are saved as "not set".
    const payload = {
      name: form.name,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
    };
    try {
      if (seller) await sellerApi.update(seller.id, payload);
      else await sellerApi.create(payload);
      toast.success(seller ? "Seller updated" : "Seller added");
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={seller ? "Edit seller" : "Add seller"}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="seller-form" className={styles.primary} disabled={busy}>
            {busy && <Spinner className="h-4 w-4 text-white" />}
            {seller ? "Save changes" : "Add seller"}
          </button>
        </>
      }
    >
      <form id="seller-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <input required maxLength={100} value={form.name} onChange={set("name")} className={styles.input} autoFocus />
        </Field>
        <Field label="Email" hint="Optional">
          <input type="email" maxLength={254} value={form.email} onChange={set("email")} className={styles.input} />
        </Field>
        <Field label="Phone" hint="Optional">
          <input type="tel" maxLength={20} value={form.phone} onChange={set("phone")} placeholder="+91 98765 43210" className={styles.input} />
        </Field>
        <Field label="Address" hint="Optional" className="sm:col-span-2">
          <textarea rows={2} maxLength={500} value={form.address} onChange={set("address")} className={styles.input} />
        </Field>
      </form>
    </Modal>
  );
}

function SellerDetails({ seller, onClose }) {
  const products = useLoad((signal) => productApi.list({ seller_id: seller.id, limit: 100 }, signal), [seller.id]);
  const items = products.data?.items ?? [];
  const contact = [
    { icon: Mail, value: seller.email },
    { icon: Phone, value: seller.phone },
    { icon: MapPin, value: seller.address },
  ];

  return (
    <Modal title={seller.name} onClose={onClose} size="max-w-2xl">
      <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Seller information</h3>
      <ul className="mt-2 space-y-1.5 text-sm text-stone-700">
        {contact.map(({ icon: Icon, value }, index) => (
          <li key={index} className="flex items-start gap-2">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" />
            <span className={value ? "break-words whitespace-pre-line" : "text-stone-400"}>{value || "Not provided"}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-stone-500">Seller since {formatDate(seller.created_at)}</p>

      <h3 className="mt-6 text-xs font-semibold tracking-wide text-stone-500 uppercase">
        Products{products.data ? ` (${products.data.total})` : ""}
      </h3>
      {products.error ? (
        <p className="mt-2 text-sm text-red-700">{products.error}</p>
      ) : !products.data ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <p className="mt-2 text-sm text-stone-500">This seller has no products yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-stone-100 rounded-lg border border-stone-200">
          {items.map((product) => (
            <li key={product.id} className="flex items-center gap-3 px-3 py-2">
              <ProductThumb src={product.image_url} className="h-9 w-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-stone-900">{product.name}</p>
                <p className="text-xs text-stone-500">{product.category.name}</p>
              </div>
              {!product.is_active && <Badge>Inactive</Badge>}
              <StockBadge stock={product.stock} />
              <span className="w-24 text-right text-sm text-stone-900 tabular-nums">{formatINR(product.price)}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function Sellers() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad((signal) => sellerApi.list(signal), []);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // a seller, or "new"
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const all = data ?? [];
  const term = search.trim().toLowerCase();
  const items = all.filter((seller) => [seller.name, seller.email, seller.phone].some((value) => value?.toLowerCase().includes(term)));

  const remove = async () => {
    try {
      await sellerApi.remove(deleting.id);
      toast.success(`${deleting.name} deleted`);
      reload();
    } catch (failure) {
      toast.error(errorMessage(failure));
    }
    setDeleting(null);
  };

  return (
    <>
      <PageHeader title="Sellers" subtitle={plural(all.length, "seller")}>
        <button className={styles.primary} onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" />
          Add seller
        </button>
      </PageHeader>

      <div className="mb-4 flex">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, email or phone" />
      </div>

      <DataTable
        columns={COLUMNS}
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={items.length === 0}
        empty={all.length ? "No sellers match your search." : "No sellers yet. Add the first one."}
      >
        {items.map((seller) => (
          <tr key={seller.id} className="hover:bg-stone-50">
            <td className={`${styles.td} font-medium text-stone-900`}>{seller.name}</td>
            <td className={styles.td}>
              {seller.email || seller.phone ? (
                <>
                  <p>{seller.email}</p>
                  <p className="text-xs text-stone-500">{seller.phone}</p>
                </>
              ) : (
                <span className="text-stone-400">Not provided</span>
              )}
            </td>
            <td className={`${styles.td} text-right tabular-nums`}>{seller.product_count}</td>
            <td className={styles.td}>{formatDate(seller.created_at)}</td>
            <td className={`${styles.td} text-right`}>
              <div className="flex justify-end gap-1">
                <button className={styles.iconButton} onClick={() => setViewing(seller)} aria-label={`View ${seller.name}`}>
                  <Eye className="h-4 w-4" />
                </button>
                <button className={styles.iconButton} onClick={() => setEditing(seller)} aria-label={`Edit ${seller.name}`}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button className={`${styles.iconButton} hover:bg-red-50 hover:text-red-600`} onClick={() => setDeleting(seller)} aria-label={`Delete ${seller.name}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </td>
          </tr>
        ))}
      </DataTable>

      {viewing && <SellerDetails seller={viewing} onClose={() => setViewing(null)} />}
      {editing && (
        <SellerForm
          seller={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete seller"
          message={
            deleting.product_count
              ? `"${deleting.name}" still has ${plural(deleting.product_count, "product")}. Move or delete them first — the server will refuse this.`
              : `Delete the seller "${deleting.name}"? A seller that appears in past orders cannot be deleted.`
          }
          onConfirm={remove}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
