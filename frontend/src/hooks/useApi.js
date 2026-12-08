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
