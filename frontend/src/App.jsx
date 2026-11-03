import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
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

const STAFF = [ROLE.ADMIN, ROLE.STAFF];
const ADMIN = [ROLE.ADMIN];

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <HashRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route path="/admin" element={<RequireRole roles={STAFF}><AdminLayout /></RequireRole>}>
              <Route index element={<DashboardPage />} />
              <Route path="users" element={<RequireRole roles={ADMIN}><UsersPage /></RequireRole>} />
              <Route path="audit-log" element={<RequireRole roles={ADMIN}><AuditLogPage /></RequireRole>} />
              <Route path="products" element={<ProductsPage />} />
              <Route path="stock-movements" element={<StockMovementsPage />} />
              <Route path="suppliers" element={<RequireRole roles={ADMIN}><SuppliersPage /></RequireRole>} />
              <Route path="pos" element={<POSPage />} />
              <Route path="orders" element={<OrdersPage />} />
              <Route path="e-invoices" element={<EInvoicesPage />} />
              <Route path="e-invoices/:id" element={<InvoiceViewPage />} />
              <Route path="sales-report" element={<RequireRole roles={ADMIN}><SalesReportPage /></RequireRole>} />
              <Route path="consultation" element={<RequireRole roles={ADMIN}><ConsultAdminPage /></RequireRole>} />
              <Route path="green" element={<RequireRole roles={ADMIN}><GreenDashboardPage /></RequireRole>} />
              <Route path="batching" element={<RequireRole roles={ADMIN}><BatchingPage /></RequireRole>} />
              <Route path="trade-ins" element={<TradeInsPage />} />
            </Route>

            <Route path="/shop" element={<StoreLayout />}>
              <Route index element={<ShopPage />} />
              <Route path="ask" element={<ChatbotPage />} />
              <Route path="cart" element={<CartPage />} />
              <Route path="orders" element={<RequireRole roles={[ROLE.CUSTOMER]}><MyOrdersPage /></RequireRole>} />
            </Route>

            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </HashRouter>
      </CartProvider>
    </AuthProvider>
  );
}
