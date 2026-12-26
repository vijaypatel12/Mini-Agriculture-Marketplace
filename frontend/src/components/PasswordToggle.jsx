import { Eye, EyeOff } from "lucide-react";

export default function PasswordToggle({ visible, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide password" : "Show password"}
      aria-pressed={visible}
      className="flex size-8 items-center justify-center rounded-full text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
    >
      {visible ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
    </button>
  );
}
