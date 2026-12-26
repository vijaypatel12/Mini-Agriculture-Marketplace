import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getToken, setSessionExpiredHandler, setToken } from "../api";
import { authApi } from "../services/api";
import { useToast } from "./ToastContext";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  // True while a saved token is being checked, so pages don't flash "logged out".
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  // src/api.js calls this when a request is rejected because the token expired.
  useEffect(() => {
    setSessionExpiredHandler(() => {
      if (!getToken()) return;
      logout();
      toast.info("Your session has expired. Please sign in again.");
    });
    return () => setSessionExpiredHandler(() => {});
  }, [logout, toast]);

  useEffect(() => {
    if (!getToken()) return undefined;
    let active = true;
    authApi
      .me()
      .then((profile) => active && setUser(profile))
      .catch((error) => {
        // Keep the token if the server was merely unreachable.
        if (error.response?.status === 401) setToken(null);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  /** `admin: true` uses the admin login endpoint, which rejects customer accounts. */
  const login = useCallback(async (email, password, { admin = false } = {}) => {
    const { access_token: token } = await authApi.login(email, password, { admin });
    setToken(token);
    try {
      const profile = await authApi.me();
      setUser(profile);
      return profile;
    } catch (error) {
      setToken(null);
      throw error;
    }
  }, []);

  /** Accepts register({ name, email, password }) or register(name, email, password). */
  const register = useCallback(
    async (nameOrFields, emailArg, passwordArg) => {
      const { name, email, password } =
        typeof nameOrFields === "object"
          ? nameOrFields
          : { name: nameOrFields, email: emailArg, password: passwordArg };
      await authApi.register({ name, email, password });
      return login(email, password);
    },
    [login],
  );

  const value = useMemo(
    () => ({ user, loading, isAdmin: user?.role === "admin", login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
