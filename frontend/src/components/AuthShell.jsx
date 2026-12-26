import { Boxes, PackageCheck, ReceiptIndianRupee } from "lucide-react";
import Logo from "./Logo";

const POINTS = [
  { icon: Boxes, text: "Live stock from every seller" },
  { icon: ReceiptIndianRupee, text: "Full price with GST before you pay" },
  { icon: PackageCheck, text: "Track each order to your door" },
];

/** Two-panel layout shared by the sign-in and registration pages. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="container-page py-10 lg:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xl lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="hero-surface relative hidden flex-col justify-between overflow-hidden p-10 lg:flex">
          <div className="relative">
            <Logo light />
            <h2 className="mt-12 text-4xl leading-tight font-semibold text-white">
              Farm supplies, <span className="text-harvest-300 italic">made simple.</span>
            </h2>
            <ul className="mt-10 space-y-5">
              {POINTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-4 text-brand-50">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-harvest-300">
                    <Icon className="size-5" />
                  </span>
                  <span className="font-medium">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div className="animate-fade-up p-6 sm:p-10 lg:p-12">
          <h1 className="text-3xl font-semibold">{title}</h1>
          <p className="mt-2 text-stone-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 border-t border-stone-200 pt-6 text-center text-sm text-stone-600">{footer}</p>
        </div>
      </div>
    </div>
  );
}
