import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { cartApi, getErrorMessage } from "../services/api";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const CartContext = createContext(null);

/**
 * The cart lives on the server. Every change returns the full cart with
 * seller groups, subtotal, GST and total, so nothing is calculated here.
 */
export function CartProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setCart(await cartApi.get());
    } catch (err) {
      setError(getErrorMessage(err, "Could not load your cart."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      refresh();
    } else {
      setCart(null);
      setError("");
    }
  }, [user, refresh]);

  /** Runs a cart request, stores the new cart and reports failures. */
  const run = useCallback(
    async (request, successMessage) => {
      try {
        setCart(await request());
        if (successMessage) toast.success(successMessage);
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not update your cart."));
        return false;
      }
    },
    [toast],
  );

  const addItem = useCallback(
    async (product, quantity = 1) => {
      if (!user) {
        toast.info("Please sign in to add products to your cart.");
        navigate("/login", { state: { from: location } });
        return false;
      }
      return run(() => cartApi.add(product.id, quantity), `${product.name} added to cart`);
    },
    [user, toast, navigate, location, run],
  );

  const updateItem = useCallback(
    (productId, quantity) => run(() => cartApi.update(productId, quantity)),
    [run],
  );

  const removeItem = useCallback(
    (productId, name) => run(() => cartApi.remove(productId), `${name || "Product"} removed from cart`),
    [run],
  );

  const clearCart = useCallback(() => run(() => cartApi.clear(), "Cart cleared"), [run]);

  const value = useMemo(() => {
    const lines =
      cart?.sellers.flatMap((group) =>
        group.items.map((item) => ({ ...item, seller_name: group.seller_name })),
      ) ?? [];
    return {
      cart,
      lines,
      itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
      quantityOf: (productId) => lines.find((line) => line.product_id === productId)?.quantity ?? 0,
      loading,
      error,
      refresh,
      addItem,
      updateItem,
      removeItem,
      clearCart,
    };
  }, [cart, loading, error, refresh, addItem, updateItem, removeItem, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
