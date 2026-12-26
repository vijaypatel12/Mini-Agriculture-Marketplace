import { BadgePercent, FileText, LayoutDashboard, LogOut, Menu, Package, ShoppingCart, Sprout, Store, Tags, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useAdminAuth } from "./auth";
import { styles } from "./ui";

const NAV = [
  { to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/categories", label: "Categories", icon: Tags },
  { to: "/admin/sellers", label: "Sellers", icon: Store },
  { to: "/admin/offers", label: "Offers", icon: BadgePercent },
  { to: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { to: "/admin/customers", label: "Customers", icon: Users },
  { to: "/admin/invoices", label: "Invoices", icon: FileText },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
        <Sprout className="h-5 w-5" />
      </span>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-white">Bharat Agrolink</p>
        <p className="text-xs text-stone-400">Admin panel</p>
      </div>
    </div>
  );
}

function Sidebar({ onNavigate }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 px-3 py-4" aria-label="Admin">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              isActive ? "bg-emerald-600 text-white" : "text-stone-300 hover:bg-stone-800 hover:text-white"
            }`
          }
        >
          <Icon className="h-4 w-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function Layout() {
  const { admin, logout } = useAdminAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const current = NAV.find((item) => pathname.startsWith(item.to));

  useEffect(() => {
    document.title = `${current?.label ?? "Admin"} · Bharat Agrolink Admin`;
  }, [current]);

  return (
    <div className="min-h-screen bg-stone-100 font-sans text-stone-800 [&_h1]:font-sans [&_h2]:font-sans [&_h3]:font-sans">
      {/* Sidebar: fixed on large screens */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-stone-900 lg:flex">
        <div className="border-b border-stone-800 px-5 py-4">
          <Brand />
        </div>
        <Sidebar />
      </aside>

      {/* Sidebar: slide-over on small screens */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-stone-900/60" onClick={() => setMenuOpen(false)} />
          <aside className="relative flex h-full w-64 flex-col bg-stone-900">
            <div className="flex items-center justify-between border-b border-stone-800 px-5 py-4">
              <Brand />
              <button onClick={() => setMenuOpen(false)} aria-label="Close menu" className="cursor-pointer text-stone-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-stone-200 bg-white px-4 sm:px-6">
          <button className={`${styles.iconButton} lg:hidden`} onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <p className="text-sm font-medium text-stone-500">{current?.label}</p>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-medium text-stone-900">{admin.name}</p>
              <p className="text-xs text-stone-500">{admin.email}</p>
            </div>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-800">
              {admin.name.charAt(0).toUpperCase()}
            </span>
            <button className={styles.secondary} onClick={logout} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
