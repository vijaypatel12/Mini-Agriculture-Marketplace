import { CircleAlert, LoaderCircle, RotateCw } from "lucide-react";

export function Spinner({ className = "size-5" }) {
  return <LoaderCircle className={`animate-spin ${className}`} aria-hidden="true" />;
}

export function PageLoader({ label = "Loading" }) {
  return (
    <div role="status" className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-brand-700">
      <Spinner className="size-9" />
      <p className="text-sm font-medium text-stone-500">{label}…</p>
    </div>
  );
}

export function ErrorState({ title = "We couldn't load this", message, onRetry, className = "" }) {
  return (
    <div role="alert" className={`card flex flex-col items-center px-6 py-14 text-center ${className}`}>
      <span className="flex size-14 items-center justify-center rounded-full bg-red-50 text-red-600">
        <CircleAlert className="size-7" />
      </span>
      <h2 className="mt-5 text-xl font-semibold">{title}</h2>
      {message && <p className="mt-2 max-w-md text-sm text-stone-600">{message}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-primary mt-6">
          <RotateCw className="size-4" /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, message, action, className = "" }) {
  return (
    <div className={`card flex flex-col items-center px-6 py-16 text-center ${className}`}>
      {Icon && (
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Icon className="size-8" strokeWidth={1.75} />
        </span>
      )}
      <h2 className="mt-5 text-xl font-semibold">{title}</h2>
      {message && <p className="mt-2 max-w-md text-sm text-stone-600">{message}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Inline message above a form. */
export function FormAlert({ message }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <p>{message}</p>
    </div>
  );
}
