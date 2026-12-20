import { useEffect, useState } from 'react';
import { useAuth } from './auth.js';
import { CartContext } from './cart.js';

// Shared by POS (staff) and Online Store (customer) — both belong to Module 3.

export function CartProvider({ children }) {
  const { user } = useAuth();
  const storageKey = user ? 'smh_cart_' + user.id : 'smh_cart_guest';
  return <SessionCart key={storageKey} storageKey={storageKey}>{children}</SessionCart>;
}

function SessionCart({ children, storageKey }) {
  // [{ product, quantity, selected_options, key }], kept for this browser tab so a refresh does not empty the cart
  const [items, setItems] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(storageKey)) ?? []; } catch { return []; }
  });
  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(items)); } catch { /* ignore */ }
  }, [items, storageKey]);

  const add = (product, quantity = 1, selected_options = {}) => setItems((prev) => {
    const options = Object.keys(selected_options).length ? selected_options : Object.fromEntries(Object.entries(product.variant_options ?? {}).map(([name, values]) => [name, values[0] ?? '']));
    const key = `${product.id}:${JSON.stringify(Object.entries(options).sort(([a], [b]) => a.localeCompare(b)))}`;
    const currentForProduct = prev.filter((item) => item.product.id === product.id).reduce((sum, item) => sum + item.quantity, 0);
    if (currentForProduct >= Number(product.stock_qty)) return prev;
    const amount = Math.max(1, Math.min(Number(quantity) || 1, Math.min(100, Number(product.stock_qty)) - currentForProduct));
    if (amount <= 0) return prev;
    const found = prev.find((item) => item.key === key);
    if (found) return prev.map((item) => item.key === key ? { ...item, quantity: item.quantity + amount } : item);
    return [...prev, { product, quantity: amount, selected_options: options, key }];
  });
  const setQty = (id, q) => setItems((prev) => {
    const target = prev.find((item) => item.key === id || item.product.id === id);
    if (!target) return prev;
    const siblingQty = prev.filter((item) => item.product.id === target.product.id && item.key !== target.key).reduce((sum, item) => sum + item.quantity, 0);
    const max = Math.max(1, Math.min(100, Number(target.product.stock_qty)) - siblingQty);
    return prev.map((item) => item.key === target.key ? { ...item, quantity: Math.max(1, Math.min(Math.floor(Number(q)) || 1, max)) } : item);
  });
  const remove = (id) => setItems((prev) => {
    const target = prev.find((item) => item.key === id || item.product.id === id);
    return target ? prev.filter((item) => item.key !== target.key) : prev;
  });
  const clear = () => setItems([]);
  const unitPrice = (product) => Number(product.promo_price) > 0 && Number(product.promo_price) < Number(product.selling_price) ? Number(product.promo_price) : Number(product.selling_price);
  const total = items.reduce((s, i) => s + unitPrice(i.product) * i.quantity, 0);

  return <CartContext.Provider value={{ items, add, setQty, remove, clear, total, unitPrice }}>{children}</CartContext.Provider>;
}

