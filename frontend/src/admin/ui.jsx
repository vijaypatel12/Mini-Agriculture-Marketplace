// Shared building blocks of the admin panel: buttons, modal, confirm dialog,
// toasts, table shell, pagination, badges.
import { AlertTriangle, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, ImageOff, Loader2, Search, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { imageSrc } from "./api";
import { statusLabel } from "./format";

// --- Class names -----------------------------------------------------------
const buttonBase =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50";

export const styles = {
  primary: `${buttonBase} bg-emerald-700 text-white hover:bg-emerald-800`,
  secondary: `${buttonBase} border border-stone-300 bg-white text-stone-700 hover:bg-stone-50`,
  danger: `${buttonBase} bg-red-600 text-white hover:bg-red-700`,
  iconButton:
    "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 " +
    "focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-40",
  input:
    "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 " +
    "focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none disabled:bg-stone-100",
  card: "rounded-xl border border-stone-200 bg-white shadow-xs",
  th: "px-4 py-3 text-left text-xs font-semibold tracking-wide whitespace-nowrap text-stone-500 uppercase",
  td: "px-4 py-3 align-middle text-sm text-stone-700",
};

// --- Small pieces ----------------------------------------------------------
export function Spinner({ className = "h-5 w-5" }) {
  return <Loader2 className={`animate-spin text-emerald-700 ${className}`} aria-label="Loading" />;
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-stone-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium text-stone-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

export function SearchInput({ value, onChange, placeholder }) {
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-xs">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
        className={`${styles.input} pl-9`}
      />
    </div>
  );
}

export function Select({ value, onChange, children, label, className = "" }) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      className={`${styles.input.replace("w-full ", "")} max-w-full cursor-pointer pr-8 ${className}`}
    >
      {children}
    </select>
  );
}

const BADGE_TONES = {
  gray: "bg-stone-100 text-stone-700 ring-stone-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  violet: "bg-violet-50 text-violet-800 ring-violet-200",
  red: "bg-red-50 text-red-700 ring-red-200",
};

export function Badge({ tone = "gray", children }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

const STATUS_TONES = {
  pending: "amber",
  confirmed: "blue",
  processing: "blue",
  shipped: "violet",
  out_for_delivery: "violet",
  delivered: "green",
  cancelled: "red",
};
export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONES[status]}>{statusLabel(status)}</Badge>;

export function StockBadge({ stock, threshold = 5 }) {
  if (stock === 0) return <Badge tone="red">Out of stock</Badge>;
  if (stock <= threshold) return <Badge tone="amber">Low: {stock}</Badge>;
  return <span className="tabular-nums">{stock}</span>;
}

export function ProductThumb({ src, className = "h-10 w-10" }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  if (!src || broken) {
    return (
      <span className={`flex shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-400 ${className}`}>
        <ImageOff className="h-4 w-4" />
      </span>
    );
  }
  return <img src={src.startsWith("blob:") ? src : imageSrc(src)} alt="" onError={() => setBroken(true)} className={`shrink-0 rounded-lg bg-stone-100 object-cover ${className}`} />;
}

// --- Table shell: loading, error and empty states in one place --------------
export function DataTable({ columns, loading, error, onRetry, empty, isEmpty, children, footer }) {
  return (
    <div className={`${styles.card} overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse">
          <thead className="border-b border-stone-200 bg-stone-50">
            <tr>
              {columns.map((column) => (
                <th key={column.label} className={`${styles.th} ${column.right ? "text-right" : ""}`}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={`divide-y divide-stone-100 ${loading ? "opacity-60" : ""}`}>{!error && children}</tbody>
        </table>
      </div>
      {error ? (
        <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
          <CircleAlert className="h-8 w-8 text-red-600" />
          <p className="text-sm text-stone-700">{error}</p>
          <button className={styles.secondary} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : isEmpty && loading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6" />
        </div>
      ) : isEmpty ? (
        <p className="px-4 py-12 text-center text-sm text-stone-500">{empty}</p>
      ) : null}
      {footer}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-stone-200 px-4 py-3 text-sm text-stone-600">
      <span>
        {first}–{last} of {total}
      </span>
      <div className="flex items-center gap-1">
        <button className={styles.iconButton} onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-1 tabular-nums">
          Page {page} of {pages}
        </span>
        <button className={styles.iconButton} onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// --- Modal -----------------------------------------------------------------
export function Modal({ title, onClose, children, footer, size = "max-w-lg", busy = false }) {
  const panel = useRef(null);
  const close = useRef(onClose);
  close.current = busy ? () => {} : onClose;

  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    const onKey = (event) => event.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-stone-900/50 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && close.current()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl outline-none sm:rounded-2xl ${size}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-3.5">
          <h2 className="text-base font-semibold text-stone-900">{title}</h2>
          <button className={styles.iconButton} onClick={() => close.current()} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-stone-200 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

/** Asks before something that cannot be undone. `onConfirm` may be async. */
export function ConfirmDialog({ title, message, confirmLabel = "Delete", onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      size="max-w-md"
      footer={
        <>
          <button className={styles.secondary} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className={styles.danger} onClick={confirm} disabled={busy}>
            {busy && <Spinner className="h-4 w-4 text-white" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <p className="pt-1.5 text-sm text-stone-700">{message}</p>
      </div>
    </Modal>
  );
}

// --- Toasts ----------------------------------------------------------------
const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);
  const show = useCallback(
    (type, message) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { id, type, message }]);
      setTimeout(() => dismiss(id), type === "error" ? 7000 : 3500);
    },
    [dismiss],
  );
  const value = useMemo(
    () => ({ success: (message) => show("success", message), error: (message) => show("error", message) }),
    [show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-lg border bg-white px-3 py-2.5 text-sm text-stone-800 shadow-lg ${
              toast.type === "error" ? "border-red-200" : "border-emerald-200"
            }`}
          >
            {toast.type === "error" ? (
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            ) : (
              <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button onClick={() => dismiss(toast.id)} aria-label="Dismiss" className="cursor-pointer text-stone-400 hover:text-stone-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
