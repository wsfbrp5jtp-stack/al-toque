"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Dish, Restaurant } from "@/data/menu";

/**
 * Un producto en el carrito. El carrito puede tener productos de varias
 * tiendas a la vez: cada producto recuerda de qué local es.
 */
export interface CartItem {
  key: string; // identificador único en el carrito: "<local>::<producto>"
  storeId: string;
  storeName: string;
  dishId: string;
  name: string;
  price: number;
  quantity: number;
}

/** Productos de un mismo local dentro del carrito. */
export interface CartStore {
  storeId: string;
  storeName: string;
  items: CartItem[];
  subtotal: number;
}

interface CartContextValue {
  items: CartItem[];
  stores: CartStore[];
  totalItems: number;
  subtotal: number;
  isCheckoutOpen: boolean;
  openCheckout: () => void;
  closeCheckout: () => void;
  getQuantity: (key: string) => number;
  addItem: (restaurant: Restaurant, dish: Dish) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
}

/** Clave de un producto en el carrito. */
export function cartKey(storeId: string, dishId: string): string {
  return `${storeId}::${dishId}`;
}

const STORAGE_KEY = "altoque-cart";

const CartContext = createContext<CartContextValue | null>(null);

/** Lee el carrito guardado, también en el formato anterior (una sola tienda). */
function readSaved(raw: string | null): CartItem[] {
  if (!raw) return [];
  const data = JSON.parse(raw) as {
    items?: Partial<CartItem>[];
    restaurantId?: string | null;
    restaurantName?: string | null;
  };
  const list = Array.isArray(data) ? data : data.items ?? [];
  return list
    .map((i: Partial<CartItem>) => {
      const storeId = i.storeId ?? data.restaurantId ?? "";
      const storeName = i.storeName ?? data.restaurantName ?? "";
      const dishId = i.dishId ?? "";
      return {
        key: cartKey(storeId, dishId),
        storeId,
        storeName,
        dishId,
        name: i.name ?? "",
        price: Number(i.price ?? 0),
        quantity: Number(i.quantity ?? 0),
      };
    })
    .filter((i: CartItem) => i.storeId && i.dishId && i.quantity > 0);
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [isCheckoutOpen, setCheckoutOpen] = useState(false);

  // Recupera el carrito guardado (si el cliente recarga la página)
  useEffect(() => {
    try {
      setItems(readSaved(window.localStorage.getItem(STORAGE_KEY)));
    } catch {
      /* sin almacenamiento o datos dañados: carrito vacío */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ items }));
    } catch {
      /* ignorar */
    }
  }, [items, loaded]);

  const addItem = useCallback((restaurant: Restaurant, dish: Dish) => {
    const key = cartKey(restaurant.id, dish.id);
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
      return [
        ...prev,
        {
          key,
          storeId: restaurant.id,
          storeName: restaurant.name,
          dishId: dish.id,
          name: dish.name,
          price: dish.price,
          quantity: 1,
        },
      ];
    });
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setItems((prev) =>
      quantity <= 0 ? prev.filter((i) => i.key !== key) : prev.map((i) => (i.key === key ? { ...i, quantity } : i))
    );
  }, []);

  const removeItem = useCallback((key: string) => setQuantity(key, 0), [setQuantity]);
  const clearCart = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(() => {
    // Agrupa por tienda, en el orden en que se agregaron
    const stores: CartStore[] = [];
    for (const item of items) {
      let store = stores.find((s) => s.storeId === item.storeId);
      if (!store) {
        store = { storeId: item.storeId, storeName: item.storeName, items: [], subtotal: 0 };
        stores.push(store);
      }
      store.items.push(item);
      store.subtotal += item.price * item.quantity;
    }
    return {
      items,
      stores,
      totalItems: items.reduce((s, i) => s + i.quantity, 0),
      subtotal: items.reduce((s, i) => s + i.price * i.quantity, 0),
      isCheckoutOpen,
      openCheckout: () => setCheckoutOpen(true),
      closeCheckout: () => setCheckoutOpen(false),
      getQuantity: (key) => items.find((i) => i.key === key)?.quantity ?? 0,
      addItem,
      setQuantity,
      removeItem,
      clearCart,
    };
  }, [items, isCheckoutOpen, addItem, setQuantity, removeItem, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return ctx;
}
