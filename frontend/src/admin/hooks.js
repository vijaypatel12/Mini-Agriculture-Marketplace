import { useCallback, useEffect, useState } from "react";

import { errorMessage, isCancelled } from "./api";

/**
 * Load data when `deps` change. `load` receives an AbortSignal, so an answer
 * to an outdated request (fast typing in a search box) is never shown.
 * While reloading, the previous data stays on screen.
 */
export function useLoad(load, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true, error: "" }));
    load(controller.signal)
      .then((data) => setState({ data, loading: false, error: "" }))
      .catch((error) => {
        if (!isCancelled(error)) setState({ data: null, loading: false, error: errorMessage(error) });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  const reload = useCallback(() => setVersion((n) => n + 1), []);
  return { ...state, reload };
}

/** The value, once it has stopped changing for `delay` ms. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
