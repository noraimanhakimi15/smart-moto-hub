import { createContext, useContext } from 'react';

// Kept separate from AuthContext.jsx so Fast Refresh works (that file exports only components).
// role_id follows the roles table: 1 manager, 2 staff, 3 customer, 4 boss
export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);
export const ROLE = { MANAGER: 1, STAFF: 2, CUSTOMER: 3, BOSS: 4 };
