import { useState } from "react";
import { ADDRESS_TYPES, addressFormValues, addressPayload, STATES, validateAddress } from "../utils/address";
import { getErrorMessage } from "../services/api";
import { FormAlert, Spinner } from "./Feedback";
import FormField from "./FormField";

/**
 * Add or edit a delivery address. `onSave(payload)` does the API call; the form
 * shows its progress and any error. Pass `address` to edit a saved one.
 * `mustBeDefault` is for a customer's first address, which is always the default.
 */
export default function AddressForm({ address, defaultName, mustBeDefault = false, onSave, onCancel, idPrefix = "address" }) {
  const [form, setForm] = useState(() => addressFormValues(address, defaultName));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);

  const isDefault = mustBeDefault || form.is_default;
  // The default can only move to another address, never be switched off here.
  const defaultLocked = mustBeDefault || Boolean(address?.is_default);

  const set = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const field = (name) => ({
    id: `${idPrefix}-${name}`,
    name,
    value: form[name],
    error: errors[name],
    onChange: (event) => set(name, event.target.value),
  });

  const digitsOnly = (name) => ({
    ...field(name),
    inputMode: "numeric",
    onChange: (event) => set(name, event.target.value.replace(/\D/g, "")),
  });

  const handleSubmit = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const found = validateAddress(form);
    setErrors(found);
    setSubmitError("");
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      document.getElementById(`${idPrefix}-${firstInvalid}`)?.focus();
      return;
    }

    setSaving(true);
    try {
      await onSave(addressPayload({ ...form, is_default: isDefault }));
    } catch (err) {
      setSubmitError(getErrorMessage(err, "Could not save the address."));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Full name" autoComplete="name" maxLength={100} {...field("full_name")} />
        <FormField
          label="Mobile number"
          type="tel"
          autoComplete="tel-national"
          maxLength={10}
          placeholder="10-digit number"
          {...digitsOnly("phone")}
        />
        <FormField
          label="House / Building number"
          autoComplete="address-line1"
          maxLength={50}
          placeholder="House no., flat or building"
          {...field("house_number")}
        />
        <FormField
          label="Street / Area"
          autoComplete="address-line2"
          maxLength={100}
          placeholder="Street, village or area"
          {...field("street")}
        />
        <FormField
          label="Landmark"
          hint="Optional"
          maxLength={80}
          placeholder="Near…"
          className="sm:col-span-2"
          {...field("landmark")}
        />
        <FormField label="City / District" autoComplete="address-level2" maxLength={60} {...field("city")} />
        <FormField label="State" as="select" autoComplete="address-level1" {...field("state")}>
          <option value="">Select state</option>
          {STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </FormField>
        <FormField label="PIN code" autoComplete="postal-code" maxLength={6} placeholder="6 digits" {...digitsOnly("pincode")} />

        <fieldset>
          <legend className="label">Address type</legend>
          <div className="flex flex-wrap gap-2">
            {ADDRESS_TYPES.map(({ value, label, icon: Icon }) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600 ${
                  form.address_type === value
                    ? "border-brand-600 bg-brand-50 text-brand-800"
                    : "border-stone-300 bg-white text-stone-700 hover:border-brand-600"
                }`}
              >
                <input
                  type="radio"
                  name={`${idPrefix}-type`}
                  value={value}
                  checked={form.address_type === value}
                  onChange={() => set("address_type", value)}
                  className="sr-only"
                />
                <Icon className="size-4" /> {label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <label className="flex items-start gap-3 text-sm text-stone-700">
        <input
          type="checkbox"
          checked={isDefault}
          disabled={defaultLocked}
          onChange={(event) => set("is_default", event.target.checked)}
          className="mt-0.5 size-4 accent-brand-700"
        />
        <span>
          <span className="font-medium text-stone-900">Make this my default address</span>
          {defaultLocked && (
            <span className="block text-xs text-stone-500">
              {mustBeDefault
                ? "Your first address is your default."
                : "This is your default. To change it, set another address as default."}
            </span>
          )}
        </span>
      </label>

      <FormAlert message={submitError} />

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving && <Spinner className="size-4" />}
          {saving ? "Saving…" : address ? "Save changes" : "Save address"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={saving} className="btn btn-ghost">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
