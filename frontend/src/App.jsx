import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth, ROLE } from './context/auth.js';
import { CartProvider } from './context/CartContext.jsx';
import { AdminLayout, StoreLayout } from './components/Layout.jsx';

import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
// Module 1
import UsersPage from './modules/m1_users/UsersPage.jsx';
import AuditLogPage from './modules/m1_users/AuditLogPage.jsx';
// Module 2
import ProductsPage from './modules/m2_inventory/ProductsPage.jsx';
import StockMovementsPage from './modules/m2_inventory/StockMovementsPage.jsx';
import SuppliersPage from './modules/m2_inventory/SuppliersPage.jsx';
// Module 3
import POSPage from './modules/m3_sales/POSPage.jsx';
import OrdersPage from './modules/m3_sales/OrdersPage.jsx';
import EInvoicesPage from './modules/m3_sales/EInvoicesPage.jsx';
import InvoiceViewPage from './modules/m3_sales/InvoiceViewPage.jsx';
import SalesReportPage from './modules/m3_sales/SalesReportPage.jsx';
import ShopPage from './modules/m3_sales/store/ShopPage.jsx';
import CartPage from './modules/m3_sales/store/CartPage.jsx';
import MyOrdersPage from './modules/m3_sales/store/MyOrdersPage.jsx';
// Module 4
import ChatbotPage from './modules/m4_chatbot/ChatbotPage.jsx';
import ConsultAdminPage from './modules/m4_chatbot/ConsultAdminPage.jsx';
// Module 5
import GreenDashboardPage from './modules/m5_analytics/GreenDashboardPage.jsx';
import BatchingPage from './modules/m5_analytics/BatchingPage.jsx';
import TradeInsPage from './modules/m5_analytics/TradeInsPage.jsx';

// Route guard: only lets the listed roles through
function RequireRole({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role_id)) return <Navigate to={user.role_id === ROLE.CUSTOMER ? '/shop' : '/admin'} replace />;
  return children;
}

const STAFF = [ROLE.MANAGER, ROLE.STAFF];
const MANAGER = [ROLE.MANAGER];
const BOSS_REPORTS = [ROLE.MANAGER, ROLE.BOSS];
const BUSINESS_VIEW = [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS];

function ApiErrorBanner() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    const onError = (event) => setMessage(event.detail || 'The request failed.');
    window.addEventListener('smh-api-error', onError);
    return () => window.removeEventListener('smh-api-error', onError);
  }, []);
  if (!message) return null;
  return (
    <div role="alert" style={{ position: 'fixed', zIndex: 9999, right: 16, top: 16, maxWidth: 440, padding: '12px 16px', borderRadius: 10, color: '#fff', background: '#8b1e1e', boxShadow: '0 8px 24px #0003' }}>
      {message} <button type="button" onClick={() => setMessage('')} style={{ marginLeft: 12, color: 'inherit', background: 'transparent', border: 0, cursor: 'pointer' }}>Dismiss</button>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <ApiErrorBanner />
        <HashRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route path="/admin" element={<RequireRole roles={BUSINESS_VIEW}><AdminLayout /></RequireRole>}>
              <Route index element={<DashboardPage />} />
              <Route path="users" element={<RequireRole roles={MANAGER}><UsersPage /></RequireRole>} />
              <Route path="audit-log" element={<RequireRole roles={BOSS_REPORTS}><AuditLogPage /></RequireRole>} />
              <Route path="products" element={<RequireRole roles={STAFF}><ProductsPage /></RequireRole>} />
              <Route path="stock-movements" element={<RequireRole roles={STAFF}><StockMovementsPage /></RequireRole>} />
              <Route path="suppliers" element={<RequireRole roles={MANAGER}><SuppliersPage /></RequireRole>} />
              <Route path="pos" element={<RequireRole roles={STAFF}><POSPage /></RequireRole>} />
              <Route path="orders" element={<RequireRole roles={STAFF}><OrdersPage /></RequireRole>} />
              <Route path="e-invoices" element={<RequireRole roles={STAFF}><EInvoicesPage /></RequireRole>} />
              <Route path="e-invoices/:id" element={<RequireRole roles={STAFF}><InvoiceViewPage /></RequireRole>} />
              <Route path="sales-report" element={<RequireRole roles={BOSS_REPORTS}><SalesReportPage /></RequireRole>} />
              <Route path="consultation" element={<RequireRole roles={MANAGER}><ConsultAdminPage /></RequireRole>} />
              <Route path="green" element={<RequireRole roles={BOSS_REPORTS}><GreenDashboardPage /></RequireRole>} />
              <Route path="batching" element={<RequireRole roles={MANAGER}><BatchingPage /></RequireRole>} />
              <Route path="trade-ins" element={<RequireRole roles={STAFF}><TradeInsPage /></RequireRole>} />
            </Route>

            <Route path="/shop" element={<StoreLayout />}>
              <Route index element={<ShopPage />} />
              <Route path="ask" element={<ChatbotPage />} />
              <Route path="cart" element={<CartPage />} />
              <Route path="orders" element={<RequireRole roles={[ROLE.CUSTOMER]}><MyOrdersPage /></RequireRole>} />
              <Route path="invoices/:id" element={<RequireRole roles={[ROLE.CUSTOMER]}><InvoiceViewPage /></RequireRole>} />
            </Route>

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </HashRouter>
      </CartProvider>
    </AuthProvider>
  );
}
