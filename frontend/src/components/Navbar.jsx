import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ClipboardList, LogOut, MapPin, Menu, Settings, ShoppingCart, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { initials } from "../utils/format";
import Logo from "./Logo";
import SearchBar from "./SearchBar";

const navLinkClass = ({ isActive }) =>
  `rounded-full px-4 py-2 text-sm font-semibold transition ${
    isActive ? "bg-brand-50 text-brand-800" : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
  }`;

const mobileLinkClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-xl px-4 py-3 text-base font-semibold transition ${
    isActive ? "bg-brand-50 text-brand-800" : "text-stone-700 hover:bg-stone-100"
  }`;

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);

  // Close menus whenever the page changes.
  useEffect(() => {
    setMobileOpen(false);
    setAccountOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!accountOpen) return undefined;
    const onPointerDown = (event) => {
      if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
    };
    const onKeyDown = (event) => event.key === "Escape" && setAccountOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    setAccountOpen(false);
    toast.success("You have been signed out.");
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-50 border-b border-stone-200/80 bg-cream/90 backdrop-blur-md">
      <div className="container-page flex h-18 items-center gap-4">
        <Logo />

        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/products" className={navLinkClass}>
            Products
          </NavLink>
          <NavLink to="/offers" className={navLinkClass}>
            Offers
          </NavLink>
          {user && (
            <NavLink to="/orders" className={navLinkClass}>
              My Orders
            </NavLink>
          )}
        </nav>

        <SearchBar className="ml-auto hidden w-full max-w-xs md:block lg:max-w-sm" />

        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          <Link
            to="/cart"
            aria-label={`Cart, ${itemCount} items`}
            className="relative flex size-11 items-center justify-center rounded-full text-stone-700 transition hover:bg-brand-50 hover:text-brand-800"
          >
            <ShoppingCart className="size-5.5" />
            {itemCount > 0 && (
              <span className="absolute top-0.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-harvest-400 px-1 text-[11px] font-bold text-brand-950 ring-2 ring-cream">
                {itemCount > 99 ? "99+" : itemCount}
              </span>
            )}
          </Link>

          {user ? (
            <div ref={accountRef} className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                className="flex items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 transition hover:bg-stone-100"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">
                  {initials(user.name)}
                </span>
                <span className="max-w-28 truncate text-sm font-semibold text-stone-800">{user.name}</span>
                <ChevronDown className={`size-4 text-stone-500 transition ${accountOpen ? "rotate-180" : ""}`} />
              </button>

              {accountOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 animate-fade-up overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl [animation-duration:150ms]"
                >
                  <div className="border-b border-stone-100 px-4 py-3">
                    <p className="truncate text-sm font-semibold text-stone-900">{user.name}</p>
                    <p className="truncate text-xs text-stone-500">{user.email}</p>
                  </div>
                  <Link
                    to="/orders"
                    role="menuitem"
                    className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-brand-50 hover:text-brand-800"
                  >
                    <ClipboardList className="size-4" /> My Orders
                  </Link>
                  <Link
                    to="/addresses"
                    role="menuitem"
                    className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-brand-50 hover:text-brand-800"
                  >
                    <MapPin className="size-4" /> My Addresses
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      role="menuitem"
                      className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-brand-50 hover:text-brand-800"
                    >
                      <Settings className="size-4" /> Admin panel
                    </Link>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="size-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden items-center gap-2 lg:flex">
              <Link to="/login" className="btn btn-ghost">
                Sign in
              </Link>
              <Link to="/register" className="btn btn-primary">
                Create account
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="flex size-11 items-center justify-center rounded-full text-stone-700 transition hover:bg-stone-100 lg:hidden"
          >
            {mobileOpen ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="animate-fade-up border-t border-stone-200 bg-cream [animation-duration:200ms] lg:hidden">
          <div className="container-page space-y-4 py-4">
            <SearchBar className="md:hidden" onSubmitted={() => setMobileOpen(false)} />

            <nav aria-label="Mobile" className="space-y-1">
              <NavLink to="/" end className={mobileLinkClass}>
                Home
              </NavLink>
              <NavLink to="/products" className={mobileLinkClass}>
                Products
              </NavLink>
              <NavLink to="/offers" className={mobileLinkClass}>
                Offers &amp; Deals
              </NavLink>
              {user && (
                <NavLink to="/orders" className={mobileLinkClass}>
                  My Orders
                </NavLink>
              )}
              {user && (
                <NavLink to="/addresses" className={mobileLinkClass}>
                  My Addresses
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin" className={mobileLinkClass}>
                  Admin panel
                </NavLink>
              )}
            </nav>

            {user ? (
              <div className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-stone-200">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">
                  {initials(user.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-stone-900">{user.name}</p>
                  <p className="truncate text-xs text-stone-500">{user.email}</p>
                </div>
                <button type="button" onClick={handleLogout} className="btn btn-outline px-4 text-red-600">
                  <LogOut className="size-4" /> Sign out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Link to="/login" className="btn btn-outline">
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Create account
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
