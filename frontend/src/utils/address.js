import { Briefcase, Home, MapPin } from "lucide-react";

export const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

export const ADDRESS_TYPES = [
  { value: "home", label: "Home", icon: Home },
  { value: "office", label: "Office", icon: Briefcase },
  { value: "other", label: "Other", icon: MapPin },
];

export const addressType = (value) => ADDRESS_TYPES.find((type) => type.value === value) ?? ADDRESS_TYPES[2];

/** Form values for a new address, or for editing a saved one. Keys match the API. */
export function addressFormValues(address, defaultName = "") {
  return {
    full_name: address?.full_name ?? defaultName,
    phone: address?.phone ?? "",
    house_number: address?.house_number ?? "",
    street: address?.street ?? "",
    landmark: address?.landmark ?? "",
    city: address?.city ?? "",
    state: address?.state ?? "",
    pincode: address?.pincode ?? "",
    address_type: address?.address_type ?? "home",
    is_default: address?.is_default ?? false,
  };
}

/** The same rules the addresses API enforces, with friendlier wording. */
export function validateAddress(form) {
  const errors = {};
  if (!form.full_name.trim()) errors.full_name = "Enter the name of the person receiving the order.";
  if (!/^[6-9]\d{9}$/.test(form.phone.trim())) errors.phone = "Enter a 10-digit mobile number.";
  if (!form.house_number.trim()) errors.house_number = "Enter the house or building number.";
  if (!form.street.trim()) errors.street = "Enter the street, village or area.";
  if (!form.city.trim()) errors.city = "Enter the city or district.";
  if (!form.state) errors.state = "Select a state.";
  if (!/^[1-9]\d{5}$/.test(form.pincode.trim())) errors.pincode = "Enter a 6-digit PIN code.";
  return errors;
}

export function addressPayload(form) {
  const payload = { address_type: form.address_type, is_default: form.is_default };
  for (const key of ["full_name", "phone", "house_number", "street", "landmark", "city", "state", "pincode"]) {
    payload[key] = form[key].trim();
  }
  return payload;
}

/** The address as display lines, without the name and phone. */
export function addressLines(address) {
  return [
    `${address.house_number}, ${address.street}`,
    address.landmark ? `Landmark: ${address.landmark}` : null,
    `${address.city}, ${address.state} - ${address.pincode}`,
  ].filter(Boolean);
}
