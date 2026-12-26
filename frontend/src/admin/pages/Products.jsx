import { Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { categoryApi, errorMessage, productApi, sellerApi } from "../api";
import { formatINR } from "../format";
import { useDebounced, useLoad } from "../hooks";
import { Badge, ConfirmDialog, DataTable, Field, Modal, PageHeader, Pagination, ProductThumb, SearchInput, Select, Spinner, StockBadge, styles, useToast } from "../ui";

const PAGE_SIZE = 10;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const COLUMNS = [
  { label: "Product" },
  { label: "Category" },
  { label: "Seller" },
  { label: "Price", right: true },
  { label: "Stock", right: true },
  { label: "Active" },
  { label: "Actions", right: true },
];

function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-wait disabled:opacity-60 ${
        checked ? "bg-emerald-600" : "bg-stone-300"
      }`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${checked ? "translate-x-4.5" : "translate-x-0.5"}`} />
    </button>
  );
}

function ProductForm({ product, categories, sellers, onClose, onSaved }) {
  const toast = useToast();
  const fileInput = useRef(null);
  const [form, setForm] = useState({
    name: product?.name ?? "",
    description: product?.description ?? "",
    price: product?.price ?? "",
    stock: product?.stock ?? 0,
    category_id: product?.category.id ?? "",
    seller_id: product?.seller.id ?? "",
    is_active: product?.is_active ?? true,
    image_url: product?.image_url ?? "",
  });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  // A local preview of the chosen file; released again when it changes.
  useEffect(() => {
    if (!file) return setPreview("");
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const chooseFile = (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    if (!IMAGE_TYPES.includes(chosen.type)) return toast.error("Choose a JPEG, PNG or WebP image.");
    if (chosen.size > MAX_IMAGE_BYTES) return toast.error("The image must be 5 MB or smaller.");
    setFile(chosen);
  };

  const removeImage = () => {
    setFile(null);
    setForm((current) => ({ ...current, image_url: "" }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const imageUrl = file ? await productApi.uploadImage(file) : form.image_url.trim() || null;
      const payload = {
        name: form.name,
        description: form.description,
        price: Number(form.price),
        stock: Number(form.stock),
        category_id: Number(form.category_id),
        seller_id: Number(form.seller_id),
        is_active: form.is_active,
        image_url: imageUrl,
      };
      if (product) await productApi.update(product.id, payload);
      else await productApi.create(payload);
      toast.success(product ? "Product updated" : "Product added");
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  const shownImage = preview || form.image_url;

  return (
    <Modal
      title={product ? "Edit product" : "Add product"}
      onClose={onClose}
      busy={busy}
      size="max-w-2xl"
      footer={
        <>
          <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="product-form" className={styles.primary} disabled={busy}>
            {busy && <Spinner className="h-4 w-4 text-white" />}
            {product ? "Save changes" : "Add product"}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <input required maxLength={200} value={form.name} onChange={set("name")} className={styles.input} autoFocus />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <textarea rows={3} maxLength={5000} value={form.description} onChange={set("description")} className={styles.input} />
        </Field>
        <Field label="Price (₹)" hint="Before GST">
          <input type="number" required min="0.01" max="10000000" step="0.01" value={form.price} onChange={set("price")} className={styles.input} />
        </Field>
        <Field label="Stock">
          <input type="number" required min="0" max="1000000" step="1" value={form.stock} onChange={set("stock")} className={styles.input} />
        </Field>
        <Field label="Category">
          <select required value={form.category_id} onChange={set("category_id")} className={styles.input}>
            <option value="" disabled>
              Choose a category
            </option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Seller">
          <select required value={form.seller_id} onChange={set("seller_id")} className={styles.input}>
            <option value="" disabled>
              Choose a seller
            </option>
            {sellers.map((seller) => (
              <option key={seller.id} value={seller.id}>
                {seller.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="sm:col-span-2">
          <span className="mb-1 block text-sm font-medium text-stone-700">Image</span>
          <div className="flex items-start gap-3">
            <ProductThumb src={shownImage} className="h-20 w-20" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap gap-2">
                <input ref={fileInput} type="file" accept={IMAGE_TYPES.join(",")} onChange={chooseFile} className="hidden" />
                <button type="button" className={styles.secondary} onClick={() => fileInput.current.click()}>
                  <Upload className="h-4 w-4" />
                  {shownImage ? "Replace image" : "Upload image"}
                </button>
                {shownImage && (
                  <button type="button" className={styles.secondary} onClick={removeImage}>
                    <X className="h-4 w-4" />
                    Remove
                  </button>
                )}
              </div>
              {file ? (
                <p className="truncate text-xs text-stone-500">{file.name} — uploaded when you save</p>
              ) : (
                <input
                  type="text"
                  placeholder="or paste an image address (https://…)"
                  aria-label="Image address"
                  maxLength={500}
                  pattern="(https?://|/).*"
                  title="An address starting with http://, https:// or /"
                  value={form.image_url}
                  onChange={set("image_url")}
                  className={styles.input}
                />
              )}
              <p className="text-xs text-stone-500">JPEG, PNG or WebP, up to 5 MB.</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:col-span-2">
          <Toggle checked={form.is_active} onChange={(value) => setForm((current) => ({ ...current, is_active: value }))} label="Active" />
          <span className="text-sm text-stone-700">{form.is_active ? "Active — customers can see and buy it" : "Inactive — hidden from customers"}</span>
        </div>
      </form>
    </Modal>
  );
}

export default function Products() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [status, setStatus] = useState(params.get("low_stock") ? "low" : "");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // a product, or "new"
  const [deleting, setDeleting] = useState(null);
  const [toggling, setToggling] = useState(null);
  const term = useDebounced(search);

  const categories = useLoad((signal) => categoryApi.list(signal), []);
  const sellers = useLoad((signal) => sellerApi.list(signal), []);
  const products = useLoad(
    (signal) =>
      productApi.list(
        {
          search: term || undefined,
          category_id: categoryId || undefined,
          seller_id: sellerId || undefined,
          active: status === "active" ? true : status === "inactive" ? false : undefined,
          low_stock: status === "low" || undefined,
          skip: (page - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
        },
        signal,
      ),
    [term, categoryId, sellerId, status, page],
  );
  const items = products.data?.items ?? [];
  const total = products.data?.total ?? 0;

  // Deleting the last row of the last page would otherwise leave an empty page.
  useEffect(() => {
    if (products.data && items.length === 0 && page > 1) setPage(page - 1);
  }, [products.data, items.length, page]);

  const filter = (setter) => (value) => {
    setter(value);
    setPage(1);
    if (params.has("low_stock")) setParams({}, { replace: true });
  };

  const toggleActive = async (product) => {
    setToggling(product.id);
    try {
      await productApi.update(product.id, { is_active: !product.is_active });
      toast.success(`${product.name} ${product.is_active ? "deactivated" : "activated"}`);
      products.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setToggling(null);
    }
  };

  const remove = async () => {
    try {
      await productApi.remove(deleting.id);
      toast.success(`${deleting.name} deleted`);
      products.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    }
    setDeleting(null);
  };

  const formReady = categories.data && sellers.data;

  return (
    <>
      <PageHeader title="Products" subtitle={`${total} ${total === 1 ? "product" : "products"} match`}>
        <button className={styles.primary} onClick={() => setEditing("new")} disabled={!formReady}>
          <Plus className="h-4 w-4" />
          Add product
        </button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap gap-2">
        <SearchInput value={search} onChange={filter(setSearch)} placeholder="Search name or description" />
        <Select value={categoryId} onChange={filter(setCategoryId)} label="Category">
          <option value="">All categories</option>
          {categories.data?.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
        <Select value={sellerId} onChange={filter(setSellerId)} label="Seller">
          <option value="">All sellers</option>
          {sellers.data?.map((seller) => (
            <option key={seller.id} value={seller.id}>
              {seller.name}
            </option>
          ))}
        </Select>
        <Select value={status} onChange={filter(setStatus)} label="Status">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="low">Low stock</option>
        </Select>
      </div>

      <DataTable
        columns={COLUMNS}
        loading={products.loading}
        error={products.error}
        onRetry={products.reload}
        isEmpty={items.length === 0}
        empty="No products match these filters."
        footer={<Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />}
      >
        {items.map((product) => (
          <tr key={product.id} className="hover:bg-stone-50">
            <td className={styles.td}>
              <div className="flex items-center gap-3">
                <ProductThumb src={product.image_url} />
                <div className="max-w-64 min-w-0">
                  <p className="truncate font-medium text-stone-900">{product.name}</p>
                  <p className="truncate text-xs text-stone-500">{product.description || "No description"}</p>
                </div>
              </div>
            </td>
            <td className={styles.td}>{product.category.name}</td>
            <td className={styles.td}>{product.seller.name}</td>
            <td className={`${styles.td} text-right tabular-nums`}>{formatINR(product.price)}</td>
            <td className={`${styles.td} text-right`}>
              <StockBadge stock={product.stock} />
            </td>
            <td className={styles.td}>
              <div className="flex items-center gap-2">
                <Toggle
                  checked={product.is_active}
                  onChange={() => toggleActive(product)}
                  disabled={toggling === product.id}
                  label={`${product.name} active`}
                />
                {!product.is_active && <Badge>Inactive</Badge>}
              </div>
            </td>
            <td className={`${styles.td} text-right`}>
              <div className="flex justify-end gap-1">
                <button className={styles.iconButton} onClick={() => setEditing(product)} disabled={!formReady} aria-label={`Edit ${product.name}`}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button className={`${styles.iconButton} hover:bg-red-50 hover:text-red-600`} onClick={() => setDeleting(product)} aria-label={`Delete ${product.name}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </td>
          </tr>
        ))}
      </DataTable>

      {editing && (
        <ProductForm
          product={editing === "new" ? null : editing}
          categories={categories.data}
          sellers={sellers.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            products.reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete product"
          message={`Delete "${deleting.name}"? It is removed from customers' carts. Past orders keep their own copy. To only hide it, deactivate it instead.`}
          onConfirm={remove}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
