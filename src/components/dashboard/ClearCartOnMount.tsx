"use client";

import { useEffect } from "react";
import { useCart } from "@/lib/cart-context";

const KEY = "hector_cart_cleared_for";

/**
 * Empties the cart after an order is placed, once per order. The page can be reloaded or
 * reached again with the back button, and by then the cart may hold the buyer's next order.
 */
export function ClearCartOnMount({ orderId }: { orderId: string }) {
  const { clearCart, hydrated } = useCart();

  useEffect(() => {
    // Not before the saved cart is read, or reading it would bring the old lines back.
    if (!hydrated) return;
    let cleared: string[] = [];
    try {
      cleared = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    } catch {
      // unreadable: treat as none
    }
    if (cleared.includes(orderId)) return;
    window.localStorage.setItem(KEY, JSON.stringify([orderId, ...cleared].slice(0, 20)));
    clearCart();
  }, [orderId, clearCart, hydrated]);

  return null;
}
