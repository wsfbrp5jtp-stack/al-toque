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

export interface CartItem {
  dishId: string;
  name: string;
  price: number;
  quantity: number;
}

interface CartState {
  restaurantId: string | null;
  restaurantName: string | null;
  items: CartItem[];
}

interface CartContextValue extends CartState {
  totalItems: number;
  subtotal: number;
  isCheckoutOpen: boolean;
  openCheckout: () => void;
  closeCheckout: () => void;
  getQuantity: (dishId: string) => number;
  addItem: (restaurant: Restaurant, dish: Dish) => void;
  setQuantity: (dishId: string, quantity: number) => void;
  removeItem: (dishId: string) => void;
  clearCart: () => void;
}

const EMPTY: CartState = { restaurantId: null, restaurantName: null, items: [] };
const STORAGE_KEY = "altoque-cart";

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartState>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [isCheckoutOpen, setCheckoutOpen] = useState(false);

  // Recupera el carrito guardado (si el cliente recarga la página)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setCart(JSON.parse(saved) as CartState);
    } catch {
      /* sin almacenamiento: el carrito vive solo en memoria */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      /* ignorar */
    }
  }, [cart, loaded]);

  const addItem = useCallback(
    (restaurant: Restaurant, dish: Dish) => {
      // Un pedido = un local. Si cambia de local, se pregunta antes de vaciar.
      const otherRestaurant =
        cart.restaurantId !== null && cart.restaurantId !== restaurant.id && cart.items.length > 0;
      if (otherRestaurant) {
        const ok = window.confirm(
          `Tu carrito tiene productos de ${cart.restaurantName}. ¿Vaciarlo y empezar un pedido en ${restaurant.name}?`
        );
        if (!ok) return;
      }
      setCart((prev) => {
        const base = prev.restaurantId === restaurant.id ? prev : EMPTY;
        const existing = base.items.find((i) => i.dishId === dish.id);
        const items = existing
          ? base.items.map((i) => (i.dishId === dish.id ? { ...i, quantity: i.quantity + 1 } : i))
          : [...base.items, { dishId: dish.id, name: dish.name, price: dish.price, quantity: 1 }];
        return { restaurantId: restaurant.id, restaurantName: restaurant.name, items };
      });
    },
    [cart.restaurantId, cart.restaurantName, cart.items.length]
  );

  const setQuantity = useCallback((dishId: string, quantity: number) => {
    setCart((prev) => {
      const items =
        quantity <= 0
          ? prev.items.filter((i) => i.dishId !== dishId)
          : prev.items.map((i) => (i.dishId === dishId ? { ...i, quantity } : i));
      return items.length === 0 ? EMPTY : { ...prev, items };
    });
  }, []);

  const removeItem = useCallback((dishId: string) => setQuantity(dishId, 0), [setQuantity]);
  const clearCart = useCallback(() => setCart(EMPTY), []);

  const value = useMemo<CartContextValue>(() => {
    const totalItems = cart.items.reduce((s, i) => s + i.quantity, 0);
    const subtotal = cart.items.reduce((s, i) => s + i.price * i.quantity, 0);
    return {
      ...cart,
      totalItems,
      subtotal,
      isCheckoutOpen,
      openCheckout: () => setCheckoutOpen(true),
      closeCheckout: () => setCheckoutOpen(false),
      getQuantity: (dishId) => cart.items.find((i) => i.dishId === dishId)?.quantity ?? 0,
      addItem,
      setQuantity,
      removeItem,
      clearCart,
    };
  }, [cart, isCheckoutOpen, addItem, setQuantity, removeItem, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>");
  return ctx;
}
