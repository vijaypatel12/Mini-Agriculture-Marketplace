import { Eye, EyeOff, Lock, Sprout } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { errorMessage } from "../api";
import { useAdminAuth } from "../auth";
import { Field, Spinner, styles } from "../ui";

export default function Login() {
  const { admin, checking, expired, login } = useAdminAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Sign in · Bharat Agrolink Admin";
  }, []);

  if (admin) {
    // Only ever return to a page inside the admin panel.
    const from = location.state?.from;
    return <Navigate to={typeof from === "string" && from.startsWith("/admin/") ? from : "/admin/dashboard"} replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
    } catch (failure) {
      const status = failure.response?.status;
      setError(
        status === 403
          ? "This account is not an admin account."
          : status === 422
            ? "Enter your email address and password."
            : errorMessage(failure, "Could not sign in. Please try again."),
      );
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-100 px-4 py-10 font-sans [&_h1]:font-sans">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-700 text-white">
            <Sprout className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-xl font-semibold text-stone-900">Bharat Agrolink Admin</h1>
          <p className="mt-1 text-sm text-stone-500">Sign in with an administrator account</p>
        </div>

        <form onSubmit={submit} className={`${styles.card} space-y-4 p-6`}>
          {expired && !error && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
              Your session ended. Please sign in again.
            </p>
          )}
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          <Field label="Email">
            <input
              type="email"
              required
              autoFocus
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={styles.input}
            />
          </Field>
          <Field label="Password">
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={`${styles.input} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer p-1 text-stone-400 hover:text-stone-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>
          <button type="submit" className={`${styles.primary} w-full`} disabled={busy || checking}>
            {busy ? <Spinner className="h-4 w-4 text-white" /> : <Lock className="h-4 w-4" />}
            Sign in
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-stone-500">Admin access only. Sign-in attempts are rate limited.</p>
      </div>
    </div>
  );
}
