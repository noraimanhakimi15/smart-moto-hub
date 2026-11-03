import { createContext, useContext } from 'react';

// Kept separate from AuthContext.jsx so Fast Refresh works (that file exports only components).
// role_id follows the roles table: 1 admin, 2 staff, 3 customer
export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export const ROLE = { ADMIN: 1, STAFF: 2, CUSTOMER: 3 };
