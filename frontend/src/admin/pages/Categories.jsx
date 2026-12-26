import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { categoryApi, errorMessage } from "../api";
import { plural } from "../format";
import { useLoad } from "../hooks";
import { ConfirmDialog, DataTable, Field, Modal, PageHeader, SearchInput, Spinner, styles, useToast } from "../ui";

const COLUMNS = [{ label: "Category" }, { label: "Products", right: true }, { label: "Actions", right: true }];

function CategoryForm({ category, onClose, onSaved }) {
  const toast = useToast();
  const [name, setName] = useState(category?.name ?? "");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (category) await categoryApi.update(category.id, { name });
      else await categoryApi.create({ name });
      toast.success(category ? "Category updated" : "Category added");
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={category ? "Edit category" : "Add category"}
      onClose={onClose}
      busy={busy}
      size="max-w-md"
      footer={
        <>
          <button type="button" className={styles.secondary} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="category-form" className={styles.primary} disabled={busy}>
            {busy && <Spinner className="h-4 w-4 text-white" />}
            {category ? "Save changes" : "Add category"}
          </button>
        </>
      }
    >
      <form id="category-form" onSubmit={submit}>
        <Field label="Name">
          <input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className={styles.input} autoFocus />
        </Field>
      </form>
    </Modal>
  );
}

export default function Categories() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad((signal) => categoryApi.list(signal), []);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // a category, or "new"
  const [deleting, setDeleting] = useState(null);

  const all = data ?? [];
  const items = all.filter((category) => category.name.toLowerCase().includes(search.trim().toLowerCase()));

  const remove = async () => {
    try {
      await categoryApi.remove(deleting.id);
      toast.success(`${deleting.name} deleted`);
      reload();
    } catch (failure) {
      toast.error(errorMessage(failure));
    }
    setDeleting(null);
  };

  return (
    <>
      <PageHeader title="Categories" subtitle={plural(all.length, "category", "categories")}>
        <button className={styles.primary} onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" />
          Add category
        </button>
      </PageHeader>

      <div className="mb-4 flex">
        <SearchInput value={search} onChange={setSearch} placeholder="Search categories" />
      </div>

      <DataTable
        columns={COLUMNS}
        loading={loading}
        error={error}
        onRetry={reload}
        isEmpty={items.length === 0}
        empty={all.length ? "No categories match your search." : "No categories yet. Add the first one."}
      >
        {items.map((category) => (
          <tr key={category.id} className="hover:bg-stone-50">
            <td className={`${styles.td} font-medium text-stone-900`}>{category.name}</td>
            <td className={`${styles.td} text-right tabular-nums`}>{category.product_count}</td>
            <td className={`${styles.td} text-right`}>
              <div className="flex justify-end gap-1">
                <button className={styles.iconButton} onClick={() => setEditing(category)} aria-label={`Edit ${category.name}`}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button className={`${styles.iconButton} hover:bg-red-50 hover:text-red-600`} onClick={() => setDeleting(category)} aria-label={`Delete ${category.name}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </td>
          </tr>
        ))}
      </DataTable>

      {editing && (
        <CategoryForm
          category={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete category"
          message={
            deleting.product_count
              ? `"${deleting.name}" still has ${plural(deleting.product_count, "product")}. Move or delete them first — the server will refuse this.`
              : `Delete the category "${deleting.name}"? This cannot be undone.`
          }
          onConfirm={remove}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
