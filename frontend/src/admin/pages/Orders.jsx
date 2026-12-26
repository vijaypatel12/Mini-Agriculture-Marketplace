import { Eye, X } from "lucide-react";
import { useState } from "react";

import { errorMessage, orderApi, sellerApi } from "../api";
import { formatDateTime, formatINR, ORDER_STATUSES, orderItemCount, plural, statusLabel } from "../format";
import { useDebounced, useLoad } from "../hooks";
import OrderDetails from "../OrderDetails";
import OrderTracking from "../OrderTracking";
import { ConfirmDialog, DataTable, Modal, PageHeader, Pagination, SearchInput, Select, Spinner, StatusBadge, styles, useToast } from "../ui";

const PAGE_SIZE = 10;
const ORDER_COLUMNS = [
  { label: "Order" },
  { label: "Customer" },
  { label: "Placed" },
  { label: "Sellers" },
  { label: "Items", right: true },
  { label: "Total", right: true },
  { label: "Status" },
  { label: "", right: true },
];
const SELLER_COLUMNS = [
  { label: "Seller" },
  { label: "Orders", right: true },
  { label: "Units sold", right: true },
  { label: "Sales (before GST)", right: true },
  { label: "", right: true },
];
const ACTION_LABELS = {
  confirmed: "Confirm order",
  processing: "Start processing",
  shipped: "Mark as shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Mark as delivered",
  cancelled: "Cancel order",
};

function OrderModal({ order, onClose, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [note, setNote] = useState("");

  const change = async (status) => {
    setBusy(status);
    try {
      onChanged(await orderApi.update(order.id, { status, description: note.trim() || null }));
      setNote("");
      toast.success(`Order #${order.id}: ${statusLabel(status)}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy("");
      setConfirmCancel(false);
    }
  };

  const next = order.next_statuses; // decided by the backend

  return (
    <>
      <Modal
        title={`Order #${order.id}`}
        onClose={onClose}
        busy={Boolean(busy)}
        size="max-w-2xl"
        footer={
          next.length === 0 ? (
            <p className="mr-auto text-sm text-stone-500">This order is {statusLabel(order.status).toLowerCase()}; its status can no longer change.</p>
          ) : (
            next.map((status) =>
              status === "cancelled" ? (
                <button key={status} className={`${styles.secondary} mr-auto text-red-700`} onClick={() => setConfirmCancel(true)} disabled={Boolean(busy)}>
                  {ACTION_LABELS[status]}
                </button>
              ) : (
                <button key={status} className={styles.primary} onClick={() => change(status)} disabled={Boolean(busy)}>
                  {busy === status && <Spinner className="h-4 w-4 text-white" />}
                  {ACTION_LABELS[status]}
                </button>
              ),
            )
          )
        }
      >
        <div className="mb-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Customer</p>
            <p className="mt-1 font-medium text-stone-900">{order.customer_name}</p>
            <p className="break-all text-stone-600">{order.customer_email}</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Status</p>
            <p className="mt-1">
              <StatusBadge status={order.status} />
            </p>
            <p className="mt-1 text-stone-600">Placed {formatDateTime(order.created_at)}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Shipping address</p>
            <p className="mt-1 break-words whitespace-pre-line text-stone-700">{order.shipping_address}</p>
          </div>
        </div>
        <OrderTracking order={order} onChanged={onChanged} />
        {next.length > 0 && (
          <label className="mb-4 block text-sm font-medium text-stone-700">
            Note for the customer with the next status change (optional)
            <input className={`${styles.input} mt-1 font-normal`} value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} placeholder="A standard message is used if empty" />
          </label>
        )}
        <p className="mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Items by seller</p>
        <OrderDetails order={order} />
      </Modal>
      {confirmCancel && (
        <ConfirmDialog
          title="Cancel order"
          message={`Cancel order #${order.id}? Its items go back into stock. A cancelled order cannot be reopened.`}
          confirmLabel="Cancel order"
          onConfirm={() => change("cancelled")}
          onClose={() => setConfirmCancel(false)}
        />
      )}
    </>
  );
}

function SellerGrouping({ onViewOrders }) {
  const { data, loading, error, reload } = useLoad((signal) => orderApi.bySeller(signal), []);
  const rows = data ?? [];
  return (
    <>
      <p className="mb-3 text-sm text-stone-500">Each seller's share of all orders that were not cancelled.</p>
      <DataTable columns={SELLER_COLUMNS} loading={loading} error={error} onRetry={reload} isEmpty={rows.length === 0} empty="No seller has sold anything yet.">
        {rows.map((row) => (
          <tr key={row.seller_id} className="hover:bg-stone-50">
            <td className={`${styles.td} font-medium text-stone-900`}>{row.seller_name}</td>
            <td className={`${styles.td} text-right tabular-nums`}>{row.order_count}</td>
            <td className={`${styles.td} text-right tabular-nums`}>{row.units_sold}</td>
            <td className={`${styles.td} text-right font-medium text-stone-900 tabular-nums`}>{formatINR(row.revenue)}</td>
            <td className={`${styles.td} text-right`}>
              <button className="cursor-pointer text-sm font-medium text-emerald-700 hover:underline" onClick={() => onViewOrders(row.seller_id)}>
                View orders
              </button>
            </td>
          </tr>
        ))}
      </DataTable>
    </>
  );
}

export default function Orders() {
  const [tab, setTab] = useState("orders");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const [changed, setChanged] = useState({}); // orders updated since the list was loaded, by id
  const term = useDebounced(search);

  const sellers = useLoad((signal) => sellerApi.list(signal), []);
  const orders = useLoad(
    (signal) =>
      orderApi.list(
        { search: term || undefined, status: status || undefined, seller_id: sellerId || undefined, skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE },
        signal,
      ),
    [term, status, sellerId, page],
  );
  const items = (orders.data?.items ?? []).map((order) => changed[order.id] ?? order);
  const total = orders.data?.total ?? 0;
  const open = items.find((order) => order.id === openId);
  const filtered = Boolean(search || status || sellerId);

  const filter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };
  const clearFilters = () => {
    setSearch("");
    setStatus("");
    setSellerId("");
    setPage(1);
  };

  return (
    <>
      <PageHeader title="Orders" subtitle={tab === "orders" ? `${plural(total, "order")}${filtered ? " match" : ""}` : "Grouped by seller"} />

      <div className="mb-4 flex gap-1 border-b border-stone-200" role="tablist">
        {[
          ["orders", "All orders"],
          ["sellers", "By seller"],
        ].map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm font-medium ${
              tab === id ? "border-emerald-700 text-emerald-800" : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "sellers" ? (
        <SellerGrouping
          onViewOrders={(id) => {
            clearFilters();
            setSellerId(String(id));
            setTab("orders");
          }}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <SearchInput value={search} onChange={filter(setSearch)} placeholder="Order number, customer name or email" />
            <Select value={status} onChange={filter(setStatus)} label="Status">
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {statusLabel(option)}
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
            {filtered && (
              <button className={styles.secondary} onClick={clearFilters}>
                <X className="h-4 w-4" />
                Clear
              </button>
            )}
          </div>

          <DataTable
            columns={ORDER_COLUMNS}
            loading={orders.loading}
            error={orders.error}
            onRetry={orders.reload}
            isEmpty={items.length === 0}
            empty={filtered ? "No orders match these filters." : "No orders have been placed yet."}
            footer={<Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />}
          >
            {items.map((order) => (
              <tr key={order.id} className="cursor-pointer hover:bg-stone-50" onClick={() => setOpenId(order.id)}>
                <td className={`${styles.td} font-medium text-stone-900`}>#{order.id}</td>
                <td className={styles.td}>
                  <p className="text-stone-900">{order.customer_name}</p>
                  <p className="text-xs text-stone-500">{order.customer_email}</p>
                </td>
                <td className={styles.td}>{formatDateTime(order.created_at)}</td>
                <td className={`${styles.td} max-w-48 truncate`}>{order.sellers.map((group) => group.seller_name).join(", ")}</td>
                <td className={`${styles.td} text-right tabular-nums`}>{orderItemCount(order)}</td>
                <td className={`${styles.td} text-right font-medium text-stone-900 tabular-nums`}>{formatINR(order.total)}</td>
                <td className={styles.td}>
                  <StatusBadge status={order.status} />
                </td>
                <td className={`${styles.td} text-right`}>
                  <button className={styles.iconButton} aria-label={`View order ${order.id}`}>
                    <Eye className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
        </>
      )}

      {open && (
        <OrderModal
          order={open}
          onClose={() => {
            setOpenId(null);
            // Refetch so filters and counts reflect any status change.
            if (changed[open.id]) {
              setChanged({});
              orders.reload();
            }
          }}
          onChanged={(updated) => setChanged((current) => ({ ...current, [updated.id]: updated }))}
        />
      )}
    </>
  );
}
