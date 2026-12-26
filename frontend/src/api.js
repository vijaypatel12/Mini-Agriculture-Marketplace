import axios from "axios";

// Backend address. Override with VITE_API_URL in frontend/.env.
export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

const TOKEN_KEY = "agrolink_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// AuthContext registers a handler so an expired token logs the user out everywhere.
let onSessionExpired = () => {};
export const setSessionExpiredHandler = (handler) => {
  onSessionExpired = handler;
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && getToken() && !url.startsWith("/auth/")) onSessionExpired();
    return Promise.reject(error);
  },
);

/** Turn an Axios error into a sentence a user can read. */
export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error.response) return "Cannot reach the server. Check that the backend is running.";
  const detail = error.response.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{loc: ["body", "price"], msg: "..."}]
    return detail.map((e) => `${e.loc?.slice(1).join(".") || "input"}: ${e.msg}`).join("; ");
  }
  return fallback;
}

/** The product list is paged (max 100 per request); fetch every page. */
export async function fetchAllProducts(params = {}) {
  const items = [];
  for (;;) {
    const { data } = await api.get("/products", { params: { ...params, skip: items.length, limit: 100 } });
    items.push(...data.items);
    if (items.length >= data.total || data.items.length === 0) return items;
  }
}

export default api;
