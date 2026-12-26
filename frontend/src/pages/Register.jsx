import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import AuthShell from "../components/AuthShell";
import { FormAlert, PageLoader, Spinner } from "../components/Feedback";
import FormField from "../components/FormField";
import PasswordToggle from "../components/PasswordToggle";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage } from "../services/api";
import { useReturnPath } from "./Login";

const MIN_PASSWORD = 8; // same rules as the backend
const MAX_PASSWORD_BYTES = 72;

function validate({ name, email, password, confirm }) {
  const errors = {};
  if (!name.trim()) errors.name = "Enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = "Enter a valid email address.";
  if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  else if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) errors.password = "This password is too long.";
  if (confirm !== password) errors.confirm = "The passwords do not match.";
  return errors;
}

export default function Register() {
  const { user, loading, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const returnPath = useReturnPath();

  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <PageLoader label="Checking your session" />;
  if (user && !submitting) return <Navigate to={returnPath} replace />;

  const field = (name) => ({
    id: name,
    value: form[name],
    error: errors[name],
    onChange: (event) => {
      setForm((current) => ({ ...current, [name]: event.target.value }));
      if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
    },
  });

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    setFormError("");
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const profile = await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      toast.success(`Welcome to Bharat Agrolink, ${profile.name.split(" ")[0]}!`);
      navigate(returnPath, { replace: true });
    } catch (err) {
      setFormError(getErrorMessage(err, "Could not create your account."));
      setSubmitting(false);
    }
  };

  const passwordType = showPassword ? "text" : "password";

  return (
    <AuthShell
      title="Create your account"
      subtitle="It takes less than a minute and it's free."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" state={location.state} className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <FormAlert message={formError} />
        <FormField label="Full name" autoComplete="name" maxLength={100} {...field("name")} />
        <FormField label="Email address" type="email" autoComplete="email" placeholder="you@example.com" {...field("email")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Password"
            type={passwordType}
            autoComplete="new-password"
            hint={`At least ${MIN_PASSWORD} characters`}
            trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
            {...field("password")}
          />
          <FormField label="Confirm password" type={passwordType} autoComplete="new-password" {...field("confirm")} />
        </div>
        <button type="submit" disabled={submitting} className="btn btn-primary btn-lg w-full">
          {submitting ? <Spinner /> : <UserPlus className="size-4.5" />}
          {submitting ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
