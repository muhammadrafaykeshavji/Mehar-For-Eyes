"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { CartDrawer } from "@/components/CartDrawer";
import {
  CUSTOMER_TOKEN_STORAGE_KEY,
  customerFetch,
  type CartItem,
  type Customer,
  type CustomerCounts,
} from "@/lib/customer-types";

const CART_STORAGE_KEY = "mehar_cart_v1";

export type StorefrontFeatureFlags = {
  showCustomerPortal: boolean;
  showOnlineOrdering: boolean;
  showAppointments: boolean;
  showVirtualTryOn: boolean;
};

type CustomerContextValue = {
  features: StorefrontFeatureFlags;
  customer: Customer | null;
  counts: CustomerCounts;
  authLoading: boolean;
  cartLoaded: boolean;
  wishlistIds: Set<string>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  refreshCustomer: () => Promise<void>;
  setCustomerSession: (customer: Customer, token?: string) => void;
  logout: () => Promise<void>;
  toggleWishlist: (
    productId: string,
  ) => Promise<"added" | "removed" | "unauthenticated">;
  addToCart: (item: Omit<CartItem, "key" | "quantity">, quantity?: number) => void;
  updateCartQty: (key: string, quantity: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;
};

const emptyCounts: CustomerCounts = {
  wishlist: 0,
  prescriptions: 0,
  orders: 0,
  appointments: 0,
};

const CustomerContext = createContext<CustomerContextValue | null>(null);

export function CustomerProvider({
  children,
  whatsappNumber,
  shopName,
  features,
}: {
  children: ReactNode;
  whatsappNumber: string;
  shopName: string;
  features: StorefrontFeatureFlags;
}) {
  const onlineOrderingEnabled =
    features.showCustomerPortal && features.showOnlineOrdering;
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [counts, setCounts] = useState<CustomerCounts>(emptyCounts);
  const [authLoading, setAuthLoading] = useState(true);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(() => new Set());
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartLoaded, setCartLoaded] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const persistCart = useCallback((next: CartItem[]) => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, []);

  // Hydrate bag from localStorage asynchronously on mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(CART_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter(
              (item): item is CartItem =>
                Boolean(item) &&
                typeof item === "object" &&
                typeof item.key === "string" &&
                item.key.length > 0 &&
                typeof item.productId === "string" &&
                item.productId.length > 0 &&
                typeof item.productSlug === "string" &&
                typeof item.productName === "string" &&
                typeof item.productBrand === "string" &&
                typeof item.productImage === "string" &&
                typeof item.lensPackage === "string" &&
                typeof item.framePricePkr === "number" &&
                Number.isFinite(item.framePricePkr) &&
                item.framePricePkr >= 0 &&
                typeof item.lensPricePkr === "number" &&
                Number.isFinite(item.lensPricePkr) &&
                item.lensPricePkr >= 0 &&
                typeof item.quantity === "number" &&
                Number.isInteger(item.quantity) &&
                item.quantity >= 1 &&
                item.quantity <= 20,
            );
            setCart(valid);
          }
        }
      } catch {
        // Ignore malformed localStorage
      } finally {
        if (active) setCartLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const refreshCustomer = useCallback(async () => {
    try {
      const meRes = await customerFetch("/api/customer/me");
      if (!meRes.ok) {
        setCustomer(null);
        setCounts(emptyCounts);
        setWishlistIds(new Set());
        if (meRes.status === 401 && typeof window !== "undefined") {
          window.localStorage.removeItem(CUSTOMER_TOKEN_STORAGE_KEY);
        }
        return;
      }
      const meData = (await meRes.json()) as {
        customer?: Customer;
        counts?: CustomerCounts;
      };
      setCustomer(meData.customer ?? null);
      setCounts(meData.counts ?? emptyCounts);

      const wishRes = await customerFetch("/api/customer/wishlist");
      if (wishRes.ok) {
        const wishData = (await wishRes.json()) as { productIds?: string[] };
        setWishlistIds(new Set(wishData.productIds ?? []));
      }
    } catch {
      // Leave current state untouched on transient network failure
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (
        !features.showCustomerPortal ||
        (typeof window !== "undefined" &&
          window.location.pathname.startsWith("/admin"))
      ) {
        setAuthLoading(false);
        return;
      }
      void refreshCustomer();
    });
    return () => {
      active = false;
    };
  }, [features.showCustomerPortal, refreshCustomer]);

  const setCustomerSession = useCallback(
    (nextCustomer: Customer, token?: string) => {
      if (token && typeof window !== "undefined") {
        window.localStorage.setItem(CUSTOMER_TOKEN_STORAGE_KEY, token);
      }
      setCustomer(nextCustomer);
      setAuthLoading(false);
      void refreshCustomer();
    },
    [refreshCustomer],
  );

  const logout = useCallback(async () => {
    const logoutPromise = customerFetch("/api/customer/logout", {
      method: "POST",
    }).catch(() => null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(CUSTOMER_TOKEN_STORAGE_KEY);
    }
    setCustomer(null);
    setCounts(emptyCounts);
    setWishlistIds(new Set());
    await logoutPromise;
  }, []);

  const toggleWishlist = useCallback(
    async (
      productId: string,
    ): Promise<"added" | "removed" | "unauthenticated"> => {
      if (!customer) {
        return "unauthenticated";
      }
      const alreadySaved = wishlistIds.has(productId);
      const res = await customerFetch(`/api/customer/wishlist/${productId}`, {
        method: alreadySaved ? "DELETE" : "POST",
      });
      if (res.status === 401) {
        setCustomer(null);
        return "unauthenticated";
      }
      if (!res.ok) {
        return alreadySaved ? "added" : "removed";
      }
      setWishlistIds((prev) => {
        const next = new Set(prev);
        if (alreadySaved) {
          next.delete(productId);
        } else {
          next.add(productId);
        }
        return next;
      });
      setCounts((prev) => ({
        ...prev,
        wishlist: Math.max(0, prev.wishlist + (alreadySaved ? -1 : 1)),
      }));
      return alreadySaved ? "removed" : "added";
    },
    [customer, wishlistIds],
  );

  const addToCart = useCallback(
    (item: Omit<CartItem, "key" | "quantity">, quantity = 1) => {
      if (!onlineOrderingEnabled) return;
      const key = `${item.productId}::${item.lensPackage}`;
      const qtyToAdd = Math.max(1, Math.min(20, quantity));
      setCart((prev) => {
        const existing = prev.find((c) => c.key === key);
        const next = existing
          ? prev.map((c) =>
              c.key === key
                ? { ...c, quantity: Math.min(20, c.quantity + qtyToAdd) }
                : c,
            )
          : [...prev, { ...item, key, quantity: qtyToAdd }];
        persistCart(next);
        return next;
      });
      setCartOpen(true);
    },
    [onlineOrderingEnabled, persistCart],
  );

  const updateCartQty = useCallback(
    (key: string, quantity: number) => {
      setCart((prev) => {
        const next =
          quantity <= 0
            ? prev.filter((c) => c.key !== key)
            : prev.map((c) =>
                c.key === key
                  ? { ...c, quantity: Math.min(20, Math.max(1, quantity)) }
                  : c,
              );
        persistCart(next);
        return next;
      });
    },
    [persistCart],
  );

  const removeFromCart = useCallback(
    (key: string) => {
      setCart((prev) => {
        const next = prev.filter((c) => c.key !== key);
        persistCart(next);
        return next;
      });
    },
    [persistCart],
  );

  const clearCart = useCallback(() => {
    setCart([]);
    persistCart([]);
  }, [persistCart]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const cartSubtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + (item.framePricePkr + item.lensPricePkr) * item.quantity,
        0,
      ),
    [cart],
  );

  const value = useMemo<CustomerContextValue>(
    () => ({
      features,
      customer,
      counts,
      authLoading,
      cartLoaded,
      wishlistIds,
      cart,
      cartCount,
      cartSubtotal,
      cartOpen,
      setCartOpen,
      refreshCustomer,
      setCustomerSession,
      logout,
      toggleWishlist,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
    }),
    [
      features,
      customer,
      counts,
      authLoading,
      cartLoaded,
      wishlistIds,
      cart,
      cartCount,
      cartSubtotal,
      cartOpen,
      refreshCustomer,
      setCustomerSession,
      logout,
      toggleWishlist,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
    ],
  );

  return (
    <CustomerContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <CartDrawerGate
          whatsappNumber={whatsappNumber}
          shopName={shopName}
          enabled={onlineOrderingEnabled}
        />
      </Suspense>
    </CustomerContext.Provider>
  );
}

function CartDrawerGate({
  whatsappNumber,
  shopName,
  enabled,
}: {
  whatsappNumber: string;
  shopName: string;
  enabled: boolean;
}) {
  const pathname = usePathname();
  if (!enabled || pathname.startsWith("/admin")) {
    return null;
  }
  return <CartDrawer whatsappNumber={whatsappNumber} shopName={shopName} />;
}

export function useCustomer() {
  const ctx = useContext(CustomerContext);
  if (!ctx) {
    throw new Error("useCustomer must be used within a CustomerProvider");
  }
  return ctx;
}
