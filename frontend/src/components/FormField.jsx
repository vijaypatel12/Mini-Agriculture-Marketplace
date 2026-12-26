/**
 * Label, control and error message in one. `as` picks the control:
 * "input" (default), "textarea" or "select" (pass <option>s as children).
 */
export default function FormField({ label, error, hint, as: Control = "input", className = "", id, trailing, children, ...props }) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <Control
          id={id}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          className={`input ${error ? "input-error" : ""} ${trailing ? "pr-12" : ""} ${Control === "textarea" ? "resize-y" : ""}`}
          {...props}
        >
          {children}
        </Control>
        {trailing && <div className="absolute inset-y-0 right-2 flex items-center">{trailing}</div>}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-xs text-stone-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
