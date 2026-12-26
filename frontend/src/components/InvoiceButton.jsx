import { Download, LoaderCircle } from "lucide-react";
import { useState } from "react";

import api from "../api";
import { useToast } from "../context/ToastContext";
import { downloadInvoice } from "../utils/invoice";

/**
 * Downloads the PDF invoice for one order.
 * Renders a <button>, so do not place it inside another button.
 */
export default function InvoiceButton({ orderId, className = "btn btn-secondary", label = "Download invoice" }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const handleClick = async (event) => {
    event.stopPropagation(); // do not toggle a card this button sits in
    setBusy(true);
    try {
      const fileName = await downloadInvoice(api, orderId);
      toast.success(`${fileName} downloaded`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className={className} disabled={busy} onClick={handleClick} data-testid="invoice-button">
      {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
      {busy ? "Preparing…" : label}
    </button>
  );
}
