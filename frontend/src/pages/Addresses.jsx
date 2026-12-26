import { useCallback, useEffect, useState } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import AddressDetails from "../components/AddressDetails";
import AddressForm from "../components/AddressForm";
import { EmptyState, ErrorState, PageLoader, Spinner } from "../components/Feedback";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { addressApi, getErrorMessage } from "../services/api";

export default function Addresses() {
  const { user } = useAuth();
  const toast = useToast();

  const [addresses, setAddresses] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // null, "new" or the id being edited
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (signal) => {
    setError("");
    try {
      setAddresses(await addressApi.list({ signal }));
    } catch (err) {
      if (signal?.aborted) return;
      setError(getErrorMessage(err, "Could not load your addresses."));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const save = async (payload) => {
    if (editing === "new") {
      await addressApi.create(payload);
      toast.success("Address added");
    } else {
      await addressApi.update(editing, payload);
      toast.success("Address updated");
    }
    setEditing(null);
    await load();
  };

  // Set-default and delete share the busy state and the reload afterwards.
  const run = async (address, action, done, failed) => {
    setBusyId(address.id);
    try {
      await action();
      toast.success(done);
    } catch (err) {
      toast.error(getErrorMessage(err, failed));
    } finally {
      await load();
      setBusyId(null);
    }
  };

  const makeDefault = (address) =>
    run(address, () => addressApi.setDefault(address.id), "Default address updated", "Could not change the default address.");

  const remove = (address) => {
    if (!window.confirm(`Delete the address for ${address.full_name}? Orders already placed keep their address.`)) return;
    if (editing === address.id) setEditing(null);
    run(address, () => addressApi.remove(address.id), "Address deleted", "Could not delete the address.");
  };

  let body;
  if (error && !addresses) {
    body = <ErrorState message={error} onRetry={() => load()} />;
  } else if (!addresses) {
    body = <PageLoader label="Loading your addresses" />;
  } else {
    const editingAddress = addresses.find((address) => address.id === editing);
    const showForm = editing === "new" || editingAddress;
    body = (
      <div className="space-y-6">
        {showForm && (
          <section className="card animate-fade-up p-6 [animation-duration:200ms]">
            <h2 className="flex items-center gap-2.5 text-xl font-semibold">
              <MapPin className="size-5 text-brand-600" /> {editingAddress ? "Edit address" : "Add a new address"}
            </h2>
            <div className="mt-5">
              <AddressForm
                key={editing}
                address={editingAddress}
                defaultName={user.name}
                mustBeDefault={addresses.length === 0}
                onSave={save}
                onCancel={() => setEditing(null)}
              />
            </div>
          </section>
        )}

        {addresses.length === 0 && !showForm ? (
          <EmptyState
            icon={MapPin}
            title="No saved addresses"
            message="Save a delivery address once and pick it in a tap every time you check out."
            action={
              <button type="button" onClick={() => setEditing("new")} className="btn btn-primary">
                <Plus className="size-4" /> Add address
              </button>
            }
          />
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2">
            {addresses
              .filter((address) => address.id !== editing)
              .map((address) => (
                <li key={address.id} className={`card flex flex-col p-5 ${address.is_default ? "ring-2 ring-brand-600/30" : ""}`}>
                  <AddressDetails address={address} />
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4">
                    <button type="button" onClick={() => setEditing(address.id)} disabled={busyId === address.id} className="btn btn-outline px-4 py-2">
                      <Pencil className="size-4" /> Edit
                    </button>
                    {!address.is_default && (
                      <button type="button" onClick={() => makeDefault(address)} disabled={busyId === address.id} className="btn btn-ghost px-4 py-2">
                        <Star className="size-4" /> Set as default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(address)}
                      disabled={busyId === address.id}
                      className="btn btn-danger ml-auto px-4 py-2"
                    >
                      {busyId === address.id ? <Spinner className="size-4" /> : <Trash2 className="size-4" />} Delete
                    </button>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader title="My addresses" subtitle="Manage where your orders are delivered." crumbs={[{ label: "My addresses" }]}>
        {addresses?.length > 0 && editing === null && (
          <button type="button" onClick={() => setEditing("new")} className="btn btn-primary">
            <Plus className="size-4" /> Add new address
          </button>
        )}
      </PageHeader>
      <div className="container-page max-w-4xl py-8 lg:py-12">{body}</div>
    </>
  );
}
