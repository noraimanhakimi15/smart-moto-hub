import { useState } from 'react';
import { AuthContext } from './auth.js';


export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('smh_user')) ?? null; } catch { return null; }
  });

  const login = (u) => {
    setUser(u);
    try { sessionStorage.setItem('smh_user', JSON.stringify(u)); } catch { /* ignore */ }
  };
  const logout = () => {
    setUser(null);
    try { sessionStorage.removeItem('smh_user'); } catch { /* ignore */ }
  };

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

