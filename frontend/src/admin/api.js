// API client for the admin panel. It is separate from the storefront's client
// on purpose: the admin session has its own token and its own sign-out.
import axios from "axios";

const TOKEN_KEY = "agrolink_admin_token";

// sessionStorage: the admin token is dropped when the tab closes and is never
// shared with other tabs. No credentials are ever stored in this code.
export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

// Where the backend runs: the same VITE_API_URL setting the storefront uses
// (see frontend/.env.example). The backend's CORS list must allow this site.
const API_ORIGIN = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

const api = axios.create({ baseURL: `${API_ORIGIN}/api`, timeout: 20000 });

/** Uploaded images are stored as server paths (/api/uploads/...); make them loadable from this site. */
export const imageSrc = (url) => (url?.startsWith("/") ? API_ORIGIN + url : url || "");

let onSessionExpired = () => {};
export const setSessionExpiredHandler = (handler) => {
  onSessionExpired = handler;
};

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // 401 on a request that carried a token: the token expired or the account was removed.
    if (error.response?.status === 401 && error.config?.headers?.Authorization) onSessionExpired();
    return Promise.reject(error);
  },
);

/** One sentence describing a failed request, safe to show to the admin. */
export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error?.response) return "Cannot reach the server. Check that the backend is running.";
  const detail = error.response.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    // FastAPI validation errors: [{ loc: ["body", "price"], msg: "..." }]
    return detail
      .map((issue) => {
        const field = issue.loc?.[issue.loc.length - 1];
        const message = String(issue.msg || "").replace(/^Value error, /, "");
        return typeof field === "string" && field !== "body" ? `${field.replaceAll("_", " ")}: ${message}` : message;
      })
      .join(". ");
  }
  return fallback;
}

export const isCancelled = (error) => axios.isCancel(error);

const data = (response) => response.data;

export const authApi = {
  // OAuth2 password form: `username` carries the email. This endpoint rejects non-admins.
  login: (email, password) =>
    api.post("/auth/admin/login", new URLSearchParams({ username: email, password })).then(data),
  me: () => api.get("/auth/me").then(data),
};

export const dashboardApi = {
  // Minutes east of UTC, so "today" on the chart is the admin's own day.
  get: (signal) =>
    api.get("/admin/dashboard", { signal, params: { days: 14, tz_offset: -new Date().getTimezoneOffset() } }).then(data),
};

export const productApi = {
  list: (params, signal) => api.get("/admin/products", { params, signal }).then(data),
  create: (payload) => api.post("/products", payload).then(data),
  update: (id, payload) => api.patch(`/products/${id}`, payload).then(data),
  remove: (id) => api.delete(`/products/${id}`),
  uploadImage: (file) => {
    const form = new FormData();
    form.append("file", file);
    return api.post("/admin/uploads/product-image", form).then((response) => response.data.url);
  },
};

export const categoryApi = {
  list: (signal) => api.get("/admin/categories", { signal }).then(data),
  create: (payload) => api.post("/categories", payload).then(data),
  update: (id, payload) => api.patch(`/categories/${id}`, payload).then(data),
  remove: (id) => api.delete(`/categories/${id}`),
};

export const sellerApi = {
  list: (signal) => api.get("/admin/sellers", { signal }).then(data),
  create: (payload) => api.post("/sellers", payload).then(data),
  update: (id, payload) => api.patch(`/sellers/${id}`, payload).then(data),
  remove: (id) => api.delete(`/sellers/${id}`),
};

export const offerApi = {
  list: (signal) => api.get("/offers", { signal }).then(data),
  create: (payload) => api.post("/admin/offers", payload).then(data),
  // Replaces the whole offer; `is_active: false` switches it off.
  update: (id, payload) => api.put(`/admin/offers/${id}`, payload).then(data),
  remove: (id) => api.delete(`/admin/offers/${id}`),
};

export const orderApi = {
  list: (params, signal) => api.get("/admin/orders", { params, signal }).then(data),
  bySeller: (signal) => api.get("/admin/orders/by-seller", { signal }).then(data),
  tracking: (id, signal) => api.get(`/orders/${id}/tracking`, { signal }).then(data),
  // Any of: status (with an optional description), tracking_number, estimated_delivery.
  update: (id, changes) => api.put(`/admin/orders/${id}/status`, changes).then(data),
};

export const customerApi = {
  list: (params, signal) => api.get("/admin/customers", { params, signal }).then(data),
  get: (id, signal) => api.get(`/admin/customers/${id}`, { signal }).then(data),
  addresses: (id, signal) => api.get(`/admin/customers/${id}/addresses`, { signal }).then(data),
};

export const invoiceApi = {
  list: (params, signal) => api.get("/admin/invoices", { params, signal }).then(data),
  get: (orderId, signal) => api.get(`/admin/invoices/${orderId}`, { signal }).then(data),

  /** Fetch the PDF with the admin token (a plain link cannot send it) and save it. Resolves with the file name. */
  async download(orderId) {
    const response = await api.get(`/orders/${orderId}/invoice`, { responseType: "blob" });
    const header = response.headers["content-disposition"] || "";
    const fileName = /filename="?([^";]+)"?/.exec(header)?.[1] || `invoice-order-${orderId}.pdf`;
    const url = URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return fileName;
  },
};
