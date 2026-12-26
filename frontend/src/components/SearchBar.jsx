import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";

/** Sends the visitor to the product listing with their search term. */
export default function SearchBar({ size = "md", placeholder = "Search seeds, fertilizers and more", onSubmitted, className = "" }) {
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const large = size === "lg";

  const submit = (event) => {
    event.preventDefault();
    const query = term.trim();
    navigate(query ? `/products?search=${encodeURIComponent(query)}` : "/products");
    setTerm("");
    onSubmitted?.();
  };

  return (
    <form onSubmit={submit} role="search" className={`relative ${className}`}>
      <Search
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-stone-400 ${
          large ? "left-5 size-5" : "left-4 size-4"
        }`}
      />
      <input
        type="search"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        maxLength={100}
        placeholder={placeholder}
        aria-label="Search products"
        className={`w-full rounded-full border border-stone-200 bg-white text-stone-900 transition placeholder:text-stone-400 focus:border-brand-600 focus:ring-3 focus:ring-brand-600/15 focus:outline-none ${
          large ? "py-4 pr-32 pl-13 text-base shadow-lg" : "py-2.5 pr-4 pl-11 text-sm"
        }`}
      />
      {large && (
        <button type="submit" className="btn btn-primary absolute top-1/2 right-2 -translate-y-1/2">
          Search
        </button>
      )}
    </form>
  );
}
