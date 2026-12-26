import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

/** Page title with a breadcrumb trail. `crumbs` is [{ label, to? }]. */
export default function PageHeader({ title, subtitle, crumbs = [], children }) {
  return (
    <div className="border-b border-stone-200/80 bg-sand/60">
      <div className={`container-page ${title ? "py-8 sm:py-10" : "py-4"}`}>
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className={`flex flex-wrap items-center gap-1.5 text-sm text-stone-500 ${title ? "mb-3" : ""}`}>
            <Link to="/" className="transition hover:text-brand-700">
              Home
            </Link>
            {crumbs.map(({ label, to }) => (
              <span key={label} className="flex min-w-0 items-center gap-1.5">
                <ChevronRight className="size-3.5 shrink-0" />
                {to ? (
                  <Link to={to} className="transition hover:text-brand-700">
                    {label}
                  </Link>
                ) : (
                  <span className="truncate font-medium text-stone-800" aria-current="page">
                    {label}
                  </span>
                )}
              </span>
            ))}
          </nav>
        )}
        {title && (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
              {subtitle && <p className="mt-2 text-stone-600">{subtitle}</p>}
            </div>
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
