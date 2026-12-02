"use client";

import { useCart } from "@/context/CartContext";
import { money } from "@/lib/utils";

/** Botón flotante del carrito: muestra ítems y subtotal y abre el checkout. */
export default function CartBar() {
  const { totalItems, subtotal, openCheckout, isCheckoutOpen, stores } = useCart();
  if (totalItems === 0 || isCheckoutOpen) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-4 pb-4">
      <button
        type="button"
        onClick={openCheckout}
        className="flex h-16 w-full items-center justify-between rounded-2xl bg-brand-cocoa px-4 text-white shadow-float active:scale-[0.99]"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-9 min-w-9 items-center justify-center rounded-full bg-brand-kraft px-2 font-display font-extrabold text-brand-ink">
            {totalItems}
          </span>
          <span className="text-left leading-tight">
            <span className="block font-bold">Ver mi pedido</span>
            <span className="block max-w-[11rem] truncate text-xs text-white/75">
              {stores.length === 1 ? stores[0].storeName : `${stores.length} tiendas`}
            </span>
          </span>
        </span>
        <span className="font-display text-lg font-extrabold">{money(subtotal)}</span>
      </button>
    </div>
  );
}
