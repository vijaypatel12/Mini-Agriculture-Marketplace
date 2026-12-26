/**
 * Storefront API calls, one function per endpoint.
 *
 * The Axios instance itself (base URL, login token, session expiry) lives in
 * src/api.js and is shared with the admin pages.
 */
import axios from "axios";
import api, { API_URL, fetchAllProducts } from "../api";

/** Turn any failed request into one sentence that can be shown to the user. */
export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (axios.isCancel(error)) return "";
  if (!error?.response) {
    return "Cannot reach the server. Please check your connection and try again.";
  }
  const detail = error.response.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    // FastAPI validation errors: [{ loc: ["body", "email"], msg: "..." }]
    return detail
      .map((issue) => {
        const field = issue.loc?.[issue.loc.length - 1];
        const message = String(issue.msg || "").replace(/^Value error, /, "");
        return typeof field === "string" && field !== "body" ? `${field}: ${message}` : message;
      })
      .join(". ");
  }
  return fallback;
}

/** Uploaded product photos have paths like /api/uploads/...; they live on the backend. */
export function resolveImageUrl(url) {
  if (!url) return null;
  return url.startsWith("/") ? `${API_URL}${url}` : url;
}

const data = (response) => response.data;

export const authApi = {
  register: (payload) => api.post("/auth/register", payload).then(data),
  // The backend uses the OAuth2 password form: `username` holds the email.
  // `admin: true` uses the admin endpoint, which rejects customer accounts.
  login: (email, password, { admin = false } = {}) =>
    api
      .post(admin ? "/auth/admin/login" : "/auth/login", new URLSearchParams({ username: email, password }))
      .then(data),
  me: () => api.get("/auth/me").then(data),
};

export const catalogApi = {
  categories: (config) => api.get("/categories", config).then(data),
  sellers: (config) => api.get("/sellers", config).then(data),
};

export const productApi = {
  list: (params, config) => api.get("/products", { ...config, params }).then(data),
  get: (id, config) => api.get(`/products/${id}`, config).then(data),
  /** Every product matching the filters (the API pages at 100 per request). */
  listAll: (params) => fetchAllProducts(params),
};

export const offerApi = {
  /** Offers running right now. Discounted prices arrive on each product as `product.offer`. */
  active: (config) => api.get("/offers/active", config).then(data),
};

export const cartApi = {
  get: () => api.get("/cart").then(data),
  add: (productId, quantity = 1) =>
    api.post("/cart/items", { product_id: productId, quantity }).then(data),
  update: (productId, quantity) => api.put(`/cart/items/${productId}`, { quantity }).then(data),
  remove: (productId) => api.delete(`/cart/items/${productId}`).then(data),
  clear: () => api.delete("/cart").then(data),
};

export const addressApi = {
  list: (config) => api.get("/addresses", config).then(data),
  create: (payload) => api.post("/addresses", payload).then(data),
  update: (id, payload) => api.put(`/addresses/${id}`, payload).then(data),
  remove: (id) => api.delete(`/addresses/${id}`),
  setDefault: (id) => api.put(`/addresses/${id}/default`).then(data),
};

export const orderApi = {
  /** Ships to one of the customer's saved addresses; the order keeps its own copy. */
  place: (addressId) => api.post("/orders", { address_id: addressId }).then(data),
  list: (params, config) => api.get("/orders/my-orders", { ...config, params }).then(data),
  get: (id) => api.get(`/orders/${id}`).then(data),
  tracking: (id, config) => api.get(`/orders/${id}/tracking`, config).then(data),
};
