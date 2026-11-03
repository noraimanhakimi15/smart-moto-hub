import { useState } from 'react';
import { CartContext } from './cart.js';

// Shared by POS (staff) and Online Store (customer) — both belong to Module 3.

export function CartProvider({ children }) {
  const [items, setItems] = useState([]); // [{ product, quantity }]

  const add = (product) =>
    setItems((prev) => {
      const found = prev.find((i) => i.product.id === product.id);
      if (found) return prev.map((i) => (i.product.id === product.id ? { ...i, quantity: Math.min(i.quantity + 1, product.stock_qty) } : i));
      return [...prev, { product, quantity: 1 }];
    });
  const setQty = (id, q) => setItems((prev) => prev.map((i) => (i.product.id === id ? { ...i, quantity: Math.max(1, Math.min(q, i.product.stock_qty)) } : i)));
  const remove = (id) => setItems((prev) => prev.filter((i) => i.product.id !== id));
  const clear = () => setItems([]);
  const total = items.reduce((s, i) => s + i.product.selling_price * i.quantity, 0);

  return <CartContext.Provider value={{ items, add, setQty, remove, clear, total }}>{children}</CartContext.Provider>;
}

