import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { authApi, setSessionExpiredHandler, tokenStore } from "./api";

const AdminAuthContext = createContext(null);

/**
 * Who is signed in to the admin panel. This only decides what the browser
 * shows; every admin API checks the admin role again on the server.
 */
export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(Boolean(tokenStore.get())); // verifying a saved token
  const [expired, setExpired] = useState(false);

  const logout = useCallback(() => {
    tokenStore.clear();
    setAdmin(null);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      logout();
      setExpired(true);
    });
    if (!tokenStore.get()) return;
    authApi
      .me()
      .then((user) => (user.role === "admin" ? setAdmin(user) : tokenStore.clear()))
      .catch(() => tokenStore.clear())
      .finally(() => setChecking(false));
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const { access_token } = await authApi.login(email, password);
    tokenStore.set(access_token);
    try {
      const user = await authApi.me();
      if (user.role !== "admin") throw new Error("Admin access required");
      setAdmin(user);
      setExpired(false);
    } catch (error) {
      tokenStore.clear();
      throw error;
    }
  }, []);

  const value = useMemo(() => ({ admin, checking, expired, login, logout }), [admin, checking, expired, login, logout]);
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export const useAdminAuth = () => useContext(AdminAuthContext);
