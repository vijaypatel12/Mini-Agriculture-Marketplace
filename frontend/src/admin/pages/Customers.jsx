import { ChevronDown, Eye } from "lucide-react";
import { useState } from "react";

import { customerApi } from "../api";
import { formatDate, formatDateTime, formatINR, orderItemCount, plural } from "../format";
import { useDebounced, useLoad } from "../hooks";
import OrderDetails from "../OrderDetails";
import { Badge, DataTable, Modal, PageHeader, Pagination, SearchInput, Spinner, StatusBadge, styles } from "../ui";

const PAGE_SIZE = 10;
const COLUMNS = [{ label: "Customer" }, { label: "Joined" }, { label: "Orders", right: true }, { label: "Total spent", right: true }, { label: "", right: true }];

function Avatar({ name }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-800">
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

const ADDRESS_TYPE_LABELS = { home: "Home", office: "Office", other: "Other" };

/** The delivery addresses the customer has saved. Past orders keep their own copy. */
function SavedAddresses({ customerId }) {
  const { data, error } = useLoad((signal) => customerApi.addresses(customerId, signal), [customerId]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!data) {
    return (
      <div className="flex justify-center py-4">
        <Spinner />
      </div>
    );
  }
  if (data.length === 0) return <p className="text-sm text-stone-500">This customer has no saved addresses.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.map((address) => (
        <li key={address.id} className="rounded-lg border border-stone-200 px-3 py-2.5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium break-words text-stone-900">{address.full_name}</span>
            <Badge>{ADDRESS_TYPE_LABELS[address.address_type] ?? address.address_type}</Badge>
            {address.is_default && <Badge tone="green">Default</Badge>}
          </div>
          <p className="mt-1 break-words text-stone-600">
            {address.house_number}, {address.street}
            {address.landmark && <span className="block">Landmark: {address.landmark}</span>}
            <span className="block">
              {address.city}, {address.state} - {address.pincode}
            </span>
          </p>
          <p className="mt-1 text-stone-600 tabular-nums">+91 {address.phone}</p>
        </li>
      ))}
    </ul>
  );
}

function CustomerModal({ customer, onClose }) {
  const { data, error } = useLoad((signal) => customerApi.get(customer.id, signal), [customer.id]);
  const [expanded, setExpanded] = useState(null);

  return (
    <Modal title="Customer" onClose={onClose} size="max-w-2xl">
      <div className="flex items-center gap-3">
        <Avatar name={customer.name} />
        <div className="min-w-0">
          <p className="font-medium text-stone-900">{customer.name}</p>
          <p className="text-sm break-all text-stone-600">{customer.email}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
        {[
          ["Joined", formatDate(customer.created_at)],
          ["Orders", (data ?? customer).order_count],
          ["Total spent", formatINR((data ?? customer).total_spent)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-stone-50 px-3 py-2">
            <dt className="text-xs text-stone-500">{label}</dt>
            <dd className="mt-0.5 font-semibold text-stone-900 tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-xs text-stone-500">Total spent leaves out cancelled orders.</p>

      <h3 className="mt-6 mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Saved addresses</h3>
      <SavedAddresses customerId={customer.id} />

      <h3 className="mt-6 mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Order history</h3>
      {error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : !data ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : data.orders.length === 0 ? (
        <p className="text-sm text-stone-500">This customer has not placed an order yet.</p>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
          {data.orders.map((order) => (
            <li key={order.id}>
              <button
                className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-stone-50"
                onClick={() => setExpanded(expanded === order.id ? null : order.id)}
                aria-expanded={expanded === order.id}
              >
                <span className="w-12 font-medium text-stone-900">#{order.id}</span>
                <span className="min-w-0 flex-1 text-stone-600">
                  {formatDateTime(order.created_at)} · {plural(orderItemCount(order), "item")}
                </span>
                <StatusBadge status={order.status} />
                <span className="w-24 text-right font-medium text-stone-900 tabular-nums">{formatINR(order.total)}</span>
                <ChevronDown className={`h-4 w-4 text-stone-400 transition ${expanded === order.id ? "rotate-180" : ""}`} />
              </button>
              {expanded === order.id && (
                <div className="border-t border-stone-100 bg-stone-50/50 px-3 py-3">
                  <p className="mb-2 text-xs break-words whitespace-pre-line text-stone-500">
                    <span className="font-semibold">Ship to:</span> {order.shipping_address}
                  </p>
                  <OrderDetails order={order} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function Customers() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState(null);
  const term = useDebounced(search);

  const customers = useLoad(
    (signal) => customerApi.list({ search: term || undefined, skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE }, signal),
    [term, page],
  );
  const items = customers.data?.items ?? [];
  const total = customers.data?.total ?? 0;

  return (
    <>
      <PageHeader title="Customers" subtitle={`${plural(total, "customer")}${search ? " match" : ""}`} />

      <div className="mb-4 flex">
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Search name or email"
        />
      </div>

      <DataTable
        columns={COLUMNS}
        loading={customers.loading}
        error={customers.error}
        onRetry={customers.reload}
        isEmpty={items.length === 0}
        empty={search ? "No customers match your search." : "No customers have registered yet."}
        footer={<Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />}
      >
        {items.map((customer) => (
          <tr key={customer.id} className="cursor-pointer hover:bg-stone-50" onClick={() => setViewing(customer)}>
            <td className={styles.td}>
              <div className="flex items-center gap-3">
                <Avatar name={customer.name} />
                <div>
                  <p className="font-medium text-stone-900">{customer.name}</p>
                  <p className="text-xs text-stone-500">{customer.email}</p>
                </div>
              </div>
            </td>
            <td className={styles.td}>{formatDate(customer.created_at)}</td>
            <td className={`${styles.td} text-right tabular-nums`}>{customer.order_count}</td>
            <td className={`${styles.td} text-right font-medium text-stone-900 tabular-nums`}>{formatINR(customer.total_spent)}</td>
            <td className={`${styles.td} text-right`}>
              <button className={styles.iconButton} aria-label={`View ${customer.name}`}>
                <Eye className="h-4 w-4" />
              </button>
            </td>
          </tr>
        ))}
      </DataTable>

      {viewing && <CustomerModal customer={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
