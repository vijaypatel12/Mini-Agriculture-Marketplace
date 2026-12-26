// The whole admin panel. Mount it at /admin/* in the app's router.
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";

import { AdminAuthProvider, useAdminAuth } from "./auth";
import Layout from "./Layout";
import Categories from "./pages/Categories";
import Customers from "./pages/Customers";
import Dashboard from "./pages/Dashboard";
import Invoices from "./pages/Invoices";
import Login from "./pages/Login";
import Offers from "./pages/Offers";
import Orders from "./pages/Orders";
import Products from "./pages/Products";
import Sellers from "./pages/Sellers";
import { Spinner, ToastProvider } from "./ui";

/** Shows the admin pages only to a signed-in admin; everyone else goes to the login page. */
function RequireAdmin() {
  const { admin, checking } = useAdminAuth();
  const location = useLocation();

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (!admin) return <Navigate to="/admin/login" state={{ from: location.pathname + location.search }} replace />;
  return <Outlet />;
}

export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="login" element={<Login />} />
          <Route element={<RequireAdmin />}>
            <Route element={<Layout />}>
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="products" element={<Products />} />
              <Route path="categories" element={<Categories />} />
              <Route path="sellers" element={<Sellers />} />
              <Route path="offers" element={<Offers />} />
              <Route path="orders" element={<Orders />} />
              <Route path="customers" element={<Customers />} />
              <Route path="invoices" element={<Invoices />} />
              <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
            </Route>
          </Route>
        </Routes>
      </ToastProvider>
    </AdminAuthProvider>
  );
}
