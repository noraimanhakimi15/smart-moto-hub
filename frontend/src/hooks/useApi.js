import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

// Usage: const [products, setProducts, loading] = useApi('/products');
export function useApi(path, enabled = true) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let alive = true;
    api.get(path)
      .then((d) => alive && setData(d))
      .catch((error) => alive && console.error(`Failed to load ${path}:`, error.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [path, enabled]);
  return [data, setData, loading];
}

export const rm = (n) => `RM ${Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// The database stores created_at / updated_at / issued_at in UTC. Show them in Malaysia time (UTC+8, no DST).
const toShopTime = (value) => new Date(new Date(`${String(value).slice(0, 19).replace(' ', 'T')}Z`).getTime() + 8 * 3600e3);
export const shopDay = (value) => (value ? toShopTime(value).toISOString().slice(0, 10) : '');
export const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayLabel = (day) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
export const when = (value) => {
  if (!value) return '—';
  const [day, time] = toShopTime(value).toISOString().split('T');
  const hour = Number(time.slice(0, 2));
  return `${dayLabel(day)} ${day.slice(0, 4)}, ${hour % 12 || 12}:${time.slice(3, 5)} ${hour < 12 ? 'am' : 'pm'}`;
};
// Order totals per shop day for the last `days` days, with empty days kept as zero.
export const salesByDay = (orders, days) => {
  const totals = {};
  orders.forEach((order) => { if (!['PENDING', 'CANCELLED'].includes(order.status)) { const day = shopDay(order.created_at); totals[day] = (totals[day] ?? 0) + Number(order.net_sales ?? order.total_amount); } });
  const end = new Date(`${today()}T00:00:00Z`).getTime();
  return Array.from({ length: days }, (_, i) => new Date(end - (days - 1 - i) * 864e5).toISOString().slice(0, 10))
    .map((day) => ({ label: dayLabel(day), value: totals[day] ?? 0 }));
};
