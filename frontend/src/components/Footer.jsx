import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Logo from "./Logo";

function FooterColumn({ title, links }) {
  return (
    <div>
      <h3 className="font-sans text-sm font-semibold tracking-wider text-white uppercase">{title}</h3>
      <ul className="mt-4 space-y-3">
        {links.map(({ to, label }) => (
          <li key={to + label}>
            <Link to={to} className="text-sm text-brand-200 transition hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Footer() {
  const { user } = useAuth();

  const shopLinks = [
    { to: "/", label: "Home" },
    { to: "/products", label: "All products" },
    { to: "/products?stock=in", label: "In stock now" },
    { to: "/products?sort=price_asc", label: "Lowest price first" },
  ];

  const accountLinks = user
    ? [
        { to: "/cart", label: "My cart" },
        { to: "/orders", label: "My orders" },
      ]
    : [
        { to: "/login", label: "Sign in" },
        { to: "/register", label: "Create account" },
      ];

  return (
    <footer className="mt-auto bg-brand-950 text-brand-100">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-brand-200">
            A marketplace for seeds, fertilizers and farm supplies. Compare sellers, see live stock and
            know the full price, GST included, before you order.
          </p>
        </div>
        <FooterColumn title="Shop" links={shopLinks} />
        <FooterColumn title="Account" links={accountLinks} />
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-brand-300 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Bharat Agrolink. All rights reserved.</p>
          <p>All prices in Indian Rupees. GST at 18% is added at checkout.</p>
        </div>
      </div>
    </footer>
  );
}
