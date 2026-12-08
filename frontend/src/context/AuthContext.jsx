import { useCallback, useState } from 'react';
import { AuthContext } from './auth.js';


export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('smh_user')) ?? null; } catch { return null; }
  });

  const login = useCallback((u, token = null) => {
    setUser(u);
    try { sessionStorage.setItem('smh_user', JSON.stringify(u)); } catch { /* ignore */ }
    try {
      if (token) sessionStorage.setItem('smh_token', token);
      else sessionStorage.removeItem('smh_token');
    } catch { /* ignore */ }
  }, []);
  const logout = useCallback(() => {
    setUser(null);
    try {
      sessionStorage.removeItem('smh_user');
      sessionStorage.removeItem('smh_token');
    } catch { /* ignore */ }
  }, []);

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

