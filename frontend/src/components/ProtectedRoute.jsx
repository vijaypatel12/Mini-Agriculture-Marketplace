import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { EmptyState, PageLoader } from "./Feedback";

/**
 * Pages inside need a login; with `admin`, an admin account.
 * This only decides what to show: the backend enforces the real permissions.
 */
export default function ProtectedRoute({ admin = false }) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="Checking your session" />;
  if (!user) return <Navigate to={admin ? "/admin/login" : "/login"} replace state={{ from: location }} />;
  if (admin && !isAdmin) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={ShieldAlert}
          title="Admin access required"
          message="You are signed in with a customer account."
          action={
            <Link to="/" className="btn btn-primary">
              Back to the store
            </Link>
          }
        />
      </div>
    );
  }
  return <Outlet />;
}
