import ReportsPage from './modules/m1_users/ReportsPage.jsx';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext.jsx';
import { useAuth, ROLE } from './context/auth.js';
import { CartProvider } from './context/CartContext.jsx';
import { AdminLayout, StoreLayout } from './components/Layout.jsx';

import PasswordRecoveryPage from './pages/PasswordRecoveryPage.jsx';
import VerifyEmailPage from './pages/VerifyEmailPage.jsx';
import AuthCallbackPage from './pages/AuthCallbackPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
// Module 1
import UsersPage from './modules/m1_users/UsersPage.jsx';
import AuditLogPage from './modules/m1_users/AuditLogPage.jsx';
import InboxPage from './modules/m1_users/InboxPage.jsx';
// Module 2
import ProductsPage from './modules/m2_inventory/ProductsPage.jsx';
import StockMovementsPage from './modules/m2_inventory/StockMovementsPage.jsx';
import SuppliersPage from './modules/m2_inventory/SuppliersPage.jsx';
// Module 3
import POSPage from './modules/m3_sales/POSPage.jsx';
import OrdersPage from './modules/m3_sales/OrdersPage.jsx';
import ReturnsAdminPage from './modules/m3_sales/ReturnsAdminPage.jsx';
import ReceiptPage from './modules/m3_sales/ReceiptPage.jsx';
import EInvoicesPage from './modules/m3_sales/EInvoicesPage.jsx';
import InvoiceViewPage from './modules/m3_sales/InvoiceViewPage.jsx';
import SalesReportPage from './modules/m3_sales/SalesReportPage.jsx';
import BookingsAdminPage from './modules/m3_sales/BookingsAdminPage.jsx';
import ShopPage from './modules/m3_sales/store/ShopPage.jsx';
import CartPage from './modules/m3_sales/store/CartPage.jsx';
import MyOrdersPage from './modules/m3_sales/store/MyOrdersPage.jsx';
import MyReturnsPage from './modules/m3_sales/store/MyReturnsPage.jsx';
import BookingPage from './modules/m3_sales/store/BookingPage.jsx';
import MyBookingsPage from './modules/m3_sales/store/MyBookingsPage.jsx';
import AccountPage from './modules/m3_sales/store/AccountPage.jsx';
// Module 4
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

function PosWorkspace() {
  const { user } = useAuth();
  return user.role_id === ROLE.MANAGER ? <OrdersPage posReview /> : <POSPage />;
}

function ApiErrorBanner() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    const onError = (event) => setMessage(event.detail || 'The request failed.');
    window.addEventListener('smh-api-error', onError);
    return () => window.removeEventListener('smh-api-error', onError);
  }, []);
  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(''), 8000);
    return () => window.clearTimeout(timer);
  }, [message]);
  if (!message) return null;
  return (
    <div role="alert" className="api-alert">
      <span>{message}</span><button type="button" onClick={() => setMessage('')}>Dismiss</button>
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
            <Route path="/forgot-password" element={<PasswordRecoveryPage key="request" />} />
            <Route path="/reset-password" element={<PasswordRecoveryPage key="reset" reset />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route path="/admin" element={<RequireRole roles={BUSINESS_VIEW}><AdminLayout /></RequireRole>}>
              <Route index element={<DashboardPage />} />
              <Route path="users" element={<RequireRole roles={MANAGER}><UsersPage /></RequireRole>} />
              <Route path="audit-log" element={<RequireRole roles={MANAGER}><AuditLogPage /></RequireRole>} />
              <Route path="inbox" element={<InboxPage />} />
              <Route path="products" element={<RequireRole roles={MANAGER}><ProductsPage /></RequireRole>} />
              <Route path="stock-movements" element={<RequireRole roles={MANAGER}><StockMovementsPage /></RequireRole>} />
              <Route path="suppliers" element={<RequireRole roles={MANAGER}><SuppliersPage /></RequireRole>} />
              <Route path="pos" element={<RequireRole roles={STAFF}><PosWorkspace /></RequireRole>} />
              <Route path="orders" element={<RequireRole roles={STAFF}><OrdersPage /></RequireRole>} />
              <Route path="returns" element={<RequireRole roles={STAFF}><ReturnsAdminPage /></RequireRole>} />
              <Route path="bookings" element={<RequireRole roles={STAFF}><BookingsAdminPage /></RequireRole>} />
              <Route path="receipts" element={<RequireRole roles={STAFF}><EInvoicesPage /></RequireRole>} />
              <Route path="receipts/:id" element={<RequireRole roles={STAFF}><ReceiptPage /></RequireRole>} />
              <Route path="e-invoices" element={<RequireRole roles={STAFF}><EInvoicesPage /></RequireRole>} />
              <Route path="e-invoices/:id" element={<RequireRole roles={STAFF}><InvoiceViewPage /></RequireRole>} />
              <Route path="sales-report" element={<RequireRole roles={BUSINESS_VIEW}><SalesReportPage /></RequireRole>} />
              <Route path="consultation" element={<RequireRole roles={MANAGER}><ConsultAdminPage /></RequireRole>} />
              <Route path="reports" element={<RequireRole roles={[ROLE.BOSS]}><ReportsPage boss /></RequireRole>} />
              <Route path="green" element={<RequireRole roles={BOSS_REPORTS}><GreenDashboardPage /></RequireRole>} />
              <Route path="batching" element={<RequireRole roles={MANAGER}><BatchingPage /></RequireRole>} />
              <Route path="trade-ins" element={<RequireRole roles={STAFF}><TradeInsPage /></RequireRole>} />
            </Route>

            <Route path="/shop" element={<StoreLayout />}>
              <Route index element={<ShopPage />} />
              <Route path="cart" element={<CartPage />} />
              <Route path="orders" element={<RequireRole roles={[ROLE.CUSTOMER]}><MyOrdersPage /></RequireRole>} />
              <Route path="returns" element={<RequireRole roles={[ROLE.CUSTOMER]}><MyReturnsPage /></RequireRole>} />
              <Route path="bookings" element={<RequireRole roles={[ROLE.CUSTOMER]}><MyBookingsPage /></RequireRole>} />
              <Route path="reports" element={<RequireRole roles={[ROLE.CUSTOMER]}><ReportsPage /></RequireRole>} />
              <Route path="account" element={<RequireRole roles={[ROLE.CUSTOMER]}><AccountPage /></RequireRole>} />
              <Route path="inbox" element={<RequireRole roles={[ROLE.CUSTOMER]}><InboxPage /></RequireRole>} />
              <Route path="book" element={<RequireRole roles={[ROLE.CUSTOMER]}><BookingPage /></RequireRole>} />
              <Route path="receipts/:id" element={<RequireRole roles={[ROLE.CUSTOMER]}><ReceiptPage /></RequireRole>} />
              <Route path="invoices/:id" element={<RequireRole roles={[ROLE.CUSTOMER]}><InvoiceViewPage /></RequireRole>} />
            </Route>

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </HashRouter>
      </CartProvider>
    </AuthProvider>
  );
}
