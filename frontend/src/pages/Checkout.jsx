import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Lock, Mail, MapPin, Plus, Star, Store, User } from "lucide-react";
import AddressDetails from "../components/AddressDetails";
import AddressForm from "../components/AddressForm";
import { ErrorState, FormAlert, PageLoader, Spinner } from "../components/Feedback";
import OrderSummary from "../components/OrderSummary";
import PageHeader from "../components/PageHeader";
import ProductImage from "../components/ProductImage";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { addressApi, getErrorMessage, orderApi } from "../services/api";
import { formatINR, pluralize } from "../utils/format";

export default function Checkout() {
  const { user } = useAuth();
  const { cart, lines, itemCount, loading, error: cartError, refresh } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState(null);
  const [addressError, setAddressError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [defaultBusy, setDefaultBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [placing, setPlacing] = useState(false);
  const addressSection = useRef(null);

  /** Load the saved addresses; `select` picks one, otherwise the choice is kept or falls back to the default. */
  const loadAddresses = useCallback(async (select, signal) => {
    setAddressError("");
    try {
      const list = await addressApi.list({ signal });
      setAddresses(list);
      setSelectedId((current) => {
        const wanted = select ?? current;
        if (list.some((address) => address.id === wanted)) return wanted;
        return (list.find((address) => address.is_default) ?? list[0])?.id ?? null;
      });
    } catch (err) {
      if (signal?.aborted) return;
      setAddressError(getErrorMessage(err, "Could not load your saved addresses."));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAddresses(undefined, controller.signal);
    return () => controller.abort();
  }, [loadAddresses]);

  const selected = addresses?.find((address) => address.id === selectedId);
  const showForm = adding || addresses?.length === 0;

  const saveNewAddress = async (payload) => {
    const created = await addressApi.create(payload);
    toast.success("Address saved");
    setAdding(false);
    setSubmitError("");
    await loadAddresses(created.id);
  };

  const makeDefault = async (address) => {
    setDefaultBusy(true);
    try {
      await addressApi.setDefault(address.id);
      toast.success("Default address updated");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not change the default address."));
    } finally {
      await loadAddresses();
      setDefaultBusy(false);
    }
  };

  const placeOrder = async () => {
    if (!selected) {
      setSubmitError(addresses?.length ? "Select a delivery address." : "Add a delivery address to place your order.");
      addressSection.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setSubmitError("");
    setPlacing(true);
    try {
      const order = await orderApi.place(selected.id);
      toast.success(`Order #${order.id} placed successfully`);
      // Leave first: once the cart refreshes it is empty, and this page
      // redirects empty carts back to the cart page.
      navigate("/orders", { replace: true, state: { placedOrderId: order.id } });
      refresh();
    } catch (err) {
      const message = getErrorMessage(err, "Could not place your order.");
      setSubmitError(message);
      toast.error(message);
      refresh(); // stock or prices may have changed
      loadAddresses(); // the address may have been deleted in another tab
      setPlacing(false);
    }
  };

  if (!cart && loading) return <PageLoader label="Preparing checkout" />;
  if (!cart) {
    return (
      <div className="container-page py-16">
        <ErrorState message={cartError || "Could not load your cart."} onRetry={refresh} />
      </div>
    );
  }
  if (lines.length === 0 && !placing) return <Navigate to="/cart" replace />;

  let addressBody;
  if (addressError && !addresses) {
    addressBody = (
      <div className="mt-5 space-y-3">
        <FormAlert message={addressError} />
        <button type="button" onClick={() => loadAddresses()} className="btn btn-outline">
          Try again
        </button>
      </div>
    );
  } else if (!addresses) {
    addressBody = (
      <p role="status" className="mt-5 flex items-center gap-3 text-sm text-stone-500">
        <Spinner className="size-5 text-brand-700" /> Loading your saved addresses…
      </p>
    );
  } else {
    addressBody = (
      <div className="mt-5 space-y-4">
        {addresses.length > 0 && (
          <ul className="space-y-3">
            {addresses.map((address) => {
              const isSelected = address.id === selectedId;
              return (
                <li
                  key={address.id}
                  className={`rounded-xl p-4 ring-1 transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600 ${
                    isSelected ? "bg-brand-50 ring-2 ring-brand-600" : "bg-white ring-stone-200 hover:ring-brand-300"
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-3.5">
                    <input
                      type="radio"
                      name="delivery-address"
                      checked={isSelected}
                      onChange={() => {
                        setSelectedId(address.id);
                        setSubmitError("");
                      }}
                      className="mt-1 size-4 shrink-0 accent-brand-700 focus-visible:outline-none"
                    />
                    <AddressDetails address={address} />
                  </label>
                  {!address.is_default && (
                    <button
                      type="button"
                      onClick={() => makeDefault(address)}
                      disabled={defaultBusy}
                      className="mt-3 ml-7.5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-900 disabled:opacity-50"
                    >
                      <Star className="size-3.5" /> Set as default
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {showForm ? (
          <div className="rounded-xl bg-cream p-5 ring-1 ring-stone-200">
            <h3 className="text-lg font-semibold">{addresses.length ? "Add a new address" : "Add your delivery address"}</h3>
            <div className="mt-4">
              <AddressForm
                idPrefix="checkout-address"
                defaultName={user.name}
                mustBeDefault={addresses.length === 0}
                onSave={saveNewAddress}
                onCancel={addresses.length ? () => setAdding(false) : undefined}
              />
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="btn btn-outline">
            <Plus className="size-4" /> Add a new address
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Checkout"
        subtitle="Confirm your delivery details and review your order."
        crumbs={[{ label: "Cart", to: "/cart" }, { label: "Checkout" }]}
      />

      <div className="container-page grid items-start gap-8 py-8 lg:grid-cols-[1fr_24rem] lg:py-12">
        <div className="space-y-6">
          {/* Customer details */}
          <section className="card p-6">
            <h2 className="flex items-center gap-2.5 text-xl font-semibold">
              <User className="size-5 text-brand-600" /> Customer details
            </h2>
            <div className="mt-5 flex items-center gap-4 rounded-xl bg-cream p-4 ring-1 ring-stone-200">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-stone-900">{user.name}</p>
                <p className="flex items-center gap-1.5 truncate text-sm text-stone-600">
                  <Mail className="size-3.5 shrink-0" /> {user.email}
                </p>
              </div>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-600/20 ring-inset">
                Signed in
              </span>
            </div>
          </section>

          {/* Delivery address */}
          <section ref={addressSection} className="card scroll-mt-24 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2.5 text-xl font-semibold">
                <MapPin className="size-5 text-brand-600" /> Delivery address
              </h2>
              {addresses?.length > 0 && (
                <Link to="/addresses" className="text-sm font-semibold text-brand-700 hover:text-brand-900">
                  Manage addresses
                </Link>
              )}
            </div>
            {addressBody}
          </section>

          {/* Order items, grouped by seller */}
          <section className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">Order items</h2>
              <p className="text-sm text-stone-500">
                {pluralize(itemCount, "item")} from {pluralize(cart.sellers.length, "seller")}
              </p>
            </div>

            <div className="mt-5 space-y-5">
              {cart.sellers.map((group) => (
                <div key={group.seller_id} className="overflow-hidden rounded-xl ring-1 ring-stone-200">
                  <div className="flex items-center justify-between gap-3 bg-brand-50 px-4 py-3">
                    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-brand-900">
                      <Store className="size-4 shrink-0" />
                      <span className="truncate">{group.seller_name}</span>
                    </p>
                    <p className="shrink-0 text-xs font-medium text-brand-700">{pluralize(group.items.length, "product")}</p>
                  </div>
                  <ul className="divide-y divide-stone-100">
                    {group.items.map((item) => (
                      <li key={item.product_id} className="flex items-center gap-4 px-4 py-3">
                        <ProductImage
                    product={{ name: item.product_name, image_url: item.image_url }}
                    className="size-12 shrink-0 rounded-lg"
                    iconClassName="size-6"
                  />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-stone-900">{item.product_name}</p>
                          <p className="text-sm text-stone-500 tabular-nums">
                            {formatINR(item.unit_price)} × {item.quantity}
                          </p>
                        </div>
                        <p className="shrink-0 font-semibold text-stone-900 tabular-nums">{formatINR(item.line_total)}</p>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between border-t border-stone-200 bg-cream px-4 py-3 text-sm">
                    <span className="font-medium text-stone-600">Seller subtotal</span>
                    <span className="font-bold text-stone-900 tabular-nums">{formatINR(group.subtotal)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <OrderSummary totals={cart} title="Order summary" className="lg:sticky lg:top-24">
          <div className="rounded-xl bg-cream p-4 ring-1 ring-stone-200">
            <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-stone-500 uppercase">
              <MapPin className="size-3.5" /> Deliver to
            </p>
            <div className="mt-2">
              {selected ? (
                <AddressDetails address={selected} showDefault={false} />
              ) : (
                <p className="text-sm text-stone-600">
                  {addresses?.length === 0 ? "Add a delivery address to continue." : "No delivery address selected yet."}
                </p>
              )}
            </div>
          </div>
          <FormAlert message={submitError} />
          <button type="button" onClick={placeOrder} disabled={placing} className="btn btn-primary btn-lg w-full">
            {placing ? <Spinner /> : <Lock className="size-4.5" />}
            {placing ? "Placing order…" : `Place Order · ${formatINR(cart.total)}`}
          </button>
          <Link to="/cart" className="btn btn-ghost w-full">
            <ArrowLeft className="size-4" /> Back to cart
          </Link>
          <p className="text-center text-xs leading-relaxed text-stone-500">
            Prices, GST and stock are confirmed by the server when you place the order.
          </p>
        </OrderSummary>
      </div>
    </>
  );
}
