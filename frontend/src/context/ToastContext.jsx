import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const STYLES = {
  success: { icon: CircleCheck, accent: "text-brand-600", bar: "bg-brand-600" },
  error: { icon: CircleAlert, accent: "text-red-600", bar: "bg-red-600" },
  info: { icon: Info, accent: "text-harvest-600", bar: "bg-harvest-500" },
};

const DURATION = { success: 4000, info: 4500, error: 6000 };
const MAX_VISIBLE = 4;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (type, message) => {
      if (!message) return;
      const id = ++nextId.current;
      setToasts((current) => [...current.slice(-(MAX_VISIBLE - 1)), { id, type, message }]);
      setTimeout(() => dismiss(id), DURATION[type]);
    },
    [dismiss],
  );

  const toast = useMemo(
    () => ({
      success: (message) => push("success", message),
      error: (message) => push("error", message),
      info: (message) => push("info", message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[100] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6"
      >
        {toasts.map(({ id, type, message }) => {
          const { icon: Icon, accent, bar } = STYLES[type];
          return (
            <div
              key={id}
              role={type === "error" ? "alert" : "status"}
              className="pointer-events-auto relative flex w-full animate-slide-in items-start gap-3 overflow-hidden rounded-xl border border-stone-200 bg-white py-3.5 pr-3 pl-5 shadow-lg sm:w-96"
            >
              <span className={`absolute inset-y-0 left-0 w-1.5 ${bar}`} />
              <Icon className={`mt-0.5 size-5 shrink-0 ${accent}`} />
              <p className="flex-1 text-sm font-medium text-stone-800">{message}</p>
              <button
                type="button"
                onClick={() => dismiss(id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
