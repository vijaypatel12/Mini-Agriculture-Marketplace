/**
 * Fetch an order's invoice PDF and save it.
 *
 * A plain <a href> cannot be used: the endpoint needs the login token, which
 * travels in a header. So the PDF is fetched with the given Axios client (the
 * storefront's or the admin panel's, each with its own token) and then saved.
 *
 * Resolves with the file name; rejects with an Error whose message can be shown.
 */
export async function downloadInvoice(client, orderId) {
  let response;
  try {
    response = await client.get(`/orders/${orderId}/invoice`, { responseType: "blob" });
  } catch (error) {
    throw new Error(await failureMessage(error));
  }

  // The server names the file after the invoice number: INV-2026-000042.pdf
  const header = response.headers["content-disposition"] || "";
  const fileName = /filename="?([^";]+)"?/.exec(header)?.[1] || `invoice-order-${orderId}.pdf`;

  const url = URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

async function failureMessage(error) {
  if (!error.response) return "Cannot reach the server. Please try again.";
  if (error.response.status === 404) return "This invoice could not be found.";
  if (error.response.status === 401) return "Please sign in again to download the invoice.";
  try {
    // With responseType "blob", even a JSON error body arrives as a Blob.
    const detail = JSON.parse(await error.response.data.text()).detail;
    if (typeof detail === "string") return detail;
  } catch {
    // not JSON: fall through
  }
  return "Could not download the invoice. Please try again.";
}
