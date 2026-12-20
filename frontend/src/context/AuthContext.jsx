import { useEffect, useState } from 'react';
import { AuthContext, ROLE } from './auth.js';


export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('smh_user')) ?? null; } catch { return null; }
  });

  const login = (u, token = null) => {
    if (!user && u.role_id === ROLE.CUSTOMER) {
      try {
        const guest = JSON.parse(sessionStorage.getItem('smh_cart_guest') || '[]');
        if (guest.length) {
          const key = 'smh_cart_' + u.id;
          const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
          const merged = new Map(saved.map(line => [line.key, line]));
          for (const line of guest) {
            const existing = merged.get(line.key);
            const others = [...merged.values()].filter(i => i.key !== line.key && i.product.id === line.product.id)
              .reduce((sum, i) => sum + i.quantity, 0);
            const quantity = Math.min(line.product.stock_qty - others, line.quantity + (existing?.quantity ?? 0));
            if (quantity > 0) merged.set(line.key, { ...line, quantity });
          }
          sessionStorage.setItem(key, JSON.stringify([...merged.values()]));
        }
        sessionStorage.removeItem('smh_cart_guest');
      } catch { /* Storage may be disabled. */ }
    }
    setUser(u);
    try { sessionStorage.setItem('smh_user', JSON.stringify(u)); } catch { /* ignore */ }
    try {
      if (token) sessionStorage.setItem('smh_token', token);
      else sessionStorage.removeItem('smh_token');
    } catch { /* ignore */ }
  };
  const logout = () => {
    setUser(null);
    try {
      sessionStorage.removeItem('smh_user');
      sessionStorage.removeItem('smh_token');
    } catch { /* ignore */ }
  };

  useEffect(() => {
    window.addEventListener('smh-session-ended', logout);
    return () => window.removeEventListener('smh-session-ended', logout);
  }, []);

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

