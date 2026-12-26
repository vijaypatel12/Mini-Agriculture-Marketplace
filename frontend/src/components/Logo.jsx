import { Link } from "react-router-dom";
import { Sprout } from "lucide-react";

export default function Logo({ light = false, className = "" }) {
  return (
    <Link to="/" aria-label="Bharat Agrolink home" className={`flex shrink-0 items-center gap-2.5 ${className}`}>
      <span
        className={`flex size-10 items-center justify-center rounded-xl shadow-sm ${
          light ? "bg-white/15 text-white" : "bg-brand-700 text-white"
        }`}
      >
        <Sprout className="size-5.5" strokeWidth={2.2} />
      </span>
      <span className="leading-none">
        <span
          className={`block font-display text-xl font-semibold tracking-tight ${
            light ? "text-white" : "text-brand-950"
          }`}
        >
          Bharat Agrolink
        </span>
        <span
          className={`mt-1 block text-[10px] font-semibold tracking-[0.2em] uppercase ${
            light ? "text-brand-200" : "text-brand-600"
          }`}
        >
          Farm marketplace
        </span>
      </span>
    </Link>
  );
}
