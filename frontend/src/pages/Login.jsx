import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import AuthShell from "../components/AuthShell";
import { FormAlert, PageLoader, Spinner } from "../components/Feedback";
import FormField from "../components/FormField";
import PasswordToggle from "../components/PasswordToggle";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../services/api";

/** Where to go after signing in: the page that asked for it, or home. */
export function useReturnPath(fallback = "/") {
  const from = useLocation().state?.from;
  if (!from) return fallback;
  return typeof from === "string" ? from : `${from.pathname}${from.search ?? ""}`;
}

/** With `admin`, signs in through the admin endpoint, which rejects customer accounts. */
export default function Login({ admin = false }) {
  const { user, loading, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const returnPath = useReturnPath(admin ? "/admin" : "/");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <PageLoader label="Checking your session" />;
  if (user && !submitting) return <Navigate to={returnPath} replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = {};
    if (!email.trim()) found.email = "Enter your email address.";
    if (!password) found.password = "Enter your password.";
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length) return;

    setSubmitting(true);
    try {
      const profile = await login(email.trim(), password, { admin });
      toast.success(`Welcome back, ${profile.name.split(" ")[0]}!`);
      navigate(returnPath, { replace: true });
    } catch (err) {
      setFormError(getErrorMessage(err, "Could not sign you in."));
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title={admin ? "Admin sign in" : "Welcome back"}
      subtitle={admin ? "Sign in with an admin account to manage the store." : "Sign in to see your cart and orders."}
      footer={
        admin ? (
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Customer sign in
          </Link>
        ) : (
        <>
          New to Bharat Agrolink?{" "}
          <Link to="/register" state={location.state} className="font-semibold text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
        )
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <FormAlert message={formError} />
        <FormField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          error={errors.email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <FormField
          id="password"
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          error={errors.password}
          onChange={(event) => setPassword(event.target.value)}
          trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
        />
        <button type="submit" disabled={submitting} className="btn btn-primary btn-lg w-full">
          {submitting ? <Spinner /> : <LogIn className="size-4.5" />}
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}
