import { Download, Eye, X } from "lucide-react";
import { useState } from "react";

import { invoiceApi } from "../api";
import { formatDate, formatINR, plural } from "../format";
import { useDebounced, useLoad } from "../hooks";
import { DataTable, Modal, PageHeader, Pagination, SearchInput, Spinner, StatusBadge, styles, useToast } from "../ui";

const PAGE_SIZE = 10;
const COLUMNS = [
  { label: "Invoice" },
  { label: "Order" },
  { label: "Date" },
  { label: "Customer" },
  { label: "Status" },
  { label: "Total", right: true },
  { label: "Actions", right: true },
];

/** Downloads one invoice PDF; `busy` is the order whose download is running. */
function useDownload() {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const download = async (orderId) => {
    setBusy(orderId);
    try {
      toast.success(`Downloaded ${await invoiceApi.download(orderId)}`);
    } catch (error) {
      // With a blob response the error body is not readable as JSON, so say it plainly.
      toast.error(error.response?.status === 404 ? "This invoice could not be found." : "Could not download the invoice. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  return { busy, download };
}

function InvoiceModal({ summary, onClose }) {
  const { data, error } = useLoad((signal) => invoiceApi.get(summary.order_id, signal), [summary.order_id]);
  const { busy, download } = useDownload();
  const invoice = data ?? summary;

  return (
    <Modal
      title={summary.invoice_number}
      onClose={onClose}
      size="max-w-2xl"
      footer={
        <button className={styles.primary} onClick={() => download(summary.order_id)} disabled={busy !== null}>
          {busy !== null ? <Spinner className="h-4 w-4 text-white" /> : <Download className="h-4 w-4" />}
          Download PDF
        </button>
      }
    >
      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Billed to</p>
          <p className="mt-1 font-medium text-stone-900">{invoice.customer_name}</p>
          <p className="break-all text-stone-600">{invoice.customer_email}</p>
          {data?.customer_phone && <p className="text-stone-600">{data.customer_phone}</p>}
          {data && <p className="mt-1 break-words whitespace-pre-line text-stone-600">{data.shipping_address}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Invoice</p>
          <p className="mt-1 text-stone-700">
            Order #{invoice.order_id} · {formatDate(invoice.invoice_date)}
          </p>
          <p className="mt-1">
            <StatusBadge status={invoice.status} />
          </p>
        </div>
      </div>

      <p className="mt-5 mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Items</p>
      {error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : !data ? (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-stone-200">
          <table className="w-full min-w-max text-sm">
            <thead className="bg-stone-50 text-left text-xs text-stone-500">
              <tr>
                <th className="px-3 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium">Seller</th>
                <th className="px-3 py-2 text-right font-medium">Qty</th>
                <th className="px-3 py-2 text-right font-medium">Unit price</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {data.items.map((item, index) => (
                <tr key={index}>
                  <td className="px-3 py-2 text-stone-900">
                    {item.product_name}
                    {Number(item.discount) > 0 && (
                      <span className="block text-xs text-stone-500">
                        {item.offer_title || "Discount"}: −{formatINR(item.discount)}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-stone-600">{item.seller_name}</td>
                  <td className="px-3 py-2 text-right">{item.quantity}</td>
                  <td className="px-3 py-2 text-right">{formatINR(item.unit_price)}</td>
                  <td className="px-3 py-2 text-right text-stone-900">{formatINR(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dl className="mt-3 ml-auto max-w-xs space-y-1 text-sm tabular-nums">
        <div className="flex justify-between text-stone-600">
          <dt>Subtotal</dt>
          <dd>{formatINR(invoice.subtotal)}</dd>
        </div>
        {Number(invoice.discount) > 0 && (
          <>
            <div className="flex justify-between text-stone-600">
              <dt>Discount</dt>
              <dd>−{formatINR(invoice.discount)}</dd>
            </div>
            <div className="flex justify-between text-stone-600">
              <dt>Taxable value</dt>
              <dd>{formatINR(invoice.taxable_value)}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between text-stone-600">
          <dt>GST{data ? ` (${Number(data.gst_rate)}%)` : ""}</dt>
          <dd>{formatINR(invoice.gst_amount)}</dd>
        </div>
        <div className="flex justify-between border-t border-stone-200 pt-1 font-semibold text-stone-900">
          <dt>Total</dt>
          <dd>{formatINR(invoice.total)}</dd>
        </div>
      </dl>
    </Modal>
  );
}

export default function Invoices() {
  const [search, setSearch] = useState("");
  const [orderId, setOrderId] = useState("");
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState(null);
  const { busy, download } = useDownload();
  const term = useDebounced(search);
  const orderTerm = useDebounced(orderId);

  const invoices = useLoad(
    (signal) =>
      invoiceApi.list({ search: term || undefined, order_id: orderTerm || undefined, skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE }, signal),
    [term, orderTerm, page],
  );
  const items = invoices.data?.items ?? [];
  const total = invoices.data?.total ?? 0;
  const filtered = Boolean(search || orderId);

  return (
    <>
      <PageHeader title="Invoices" subtitle={`${plural(total, "invoice")}${filtered ? " match" : ""} · one per order`} />

      <div className="mb-4 flex flex-wrap gap-2">
        <input
          type="text"
          inputMode="numeric"
          value={orderId}
          onChange={(event) => {
            setOrderId(event.target.value.replace(/\D/g, "").slice(0, 15));
            setPage(1);
          }}
          placeholder="Order ID"
          aria-label="Order ID"
          className={`${styles.input} w-28`}
        />
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder="Invoice number, customer name or email"
        />
        {filtered && (
          <button
            className={styles.secondary}
            onClick={() => {
              setSearch("");
              setOrderId("");
              setPage(1);
            }}
          >
            <X className="h-4 w-4" />
            Clear
          </button>
        )}
      </div>

      <DataTable
        columns={COLUMNS}
        loading={invoices.loading}
        error={invoices.error}
        onRetry={invoices.reload}
        isEmpty={items.length === 0}
        empty={filtered ? "No invoices match your search." : "No invoices yet. One is created with every order."}
        footer={<Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} />}
      >
        {items.map((invoice) => (
          <tr key={invoice.order_id} className="cursor-pointer hover:bg-stone-50" onClick={() => setViewing(invoice)}>
            <td className={`${styles.td} font-medium text-stone-900`}>{invoice.invoice_number}</td>
            <td className={styles.td}>#{invoice.order_id}</td>
            <td className={styles.td}>{formatDate(invoice.invoice_date)}</td>
            <td className={styles.td}>
              <p className="text-stone-900">{invoice.customer_name}</p>
              <p className="text-xs text-stone-500">{invoice.customer_email}</p>
            </td>
            <td className={styles.td}>
              <StatusBadge status={invoice.status} />
            </td>
            <td className={`${styles.td} text-right font-medium text-stone-900 tabular-nums`}>{formatINR(invoice.total)}</td>
            <td className={`${styles.td} text-right`}>
              <div className="flex justify-end gap-1">
                <button className={styles.iconButton} aria-label={`View ${invoice.invoice_number}`}>
                  <Eye className="h-4 w-4" />
                </button>
                <button
                  className={styles.iconButton}
                  aria-label={`Download ${invoice.invoice_number}`}
                  disabled={busy !== null}
                  onClick={(event) => {
                    event.stopPropagation();
                    download(invoice.order_id);
                  }}
                >
                  {busy === invoice.order_id ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                </button>
              </div>
            </td>
          </tr>
        ))}
      </DataTable>

      {viewing && <InvoiceModal summary={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
