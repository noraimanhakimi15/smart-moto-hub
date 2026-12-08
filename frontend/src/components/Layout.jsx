import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';
import { useCart } from '../context/cart.js';
import { api } from '../api/client.js';
import ChatbotPage from '../modules/m4_chatbot/ChatbotPage.jsx';

function InboxNavLink({ to, className = 'nav-link' }) {
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const refresh = () => api.get('/notifications').then((rows) => { if (active) setUnread(rows.filter((row) => !row.read_at).length); }).catch(() => {});
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user]);
  return <NavLink to={to} className={({ isActive }) => `${className} ${isActive ? 'active' : ''}`}>Inbox{unread > 0 && <span className="inbox-nav-count">{unread > 99 ? '99+' : unread}</span>}</NavLink>;
}

// Sidebar entries grouped by module. `roles` = who can see it.
const NAV = [
  { group: 'Overview', items: [{ to: '/admin', label: 'Dashboard', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS], end: true }, { to: '/admin/inbox', label: 'Inbox', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS] }] },
  { group: 'M1 · Users', items: [
    { to: '/admin/users', label: 'Users & Roles', roles: [ROLE.MANAGER] },
    { to: '/admin/audit-log', label: 'Audit Log', roles: [ROLE.MANAGER, ROLE.BOSS] },
  ] },
  { group: 'M2 · Inventory', items: [
    { to: '/admin/products', label: 'Products', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/stock-movements', label: 'Stock Movements', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/suppliers', label: 'Suppliers', roles: [ROLE.MANAGER] },
  ] },
  { group: 'M3 · Sales', items: [
    { to: '/admin/pos', label: 'POS', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/orders', label: 'Orders', roles: [ROLE.MANAGER, ROLE.STAFF] },
      { to: '/admin/returns', label: 'Returns & refunds', roles: [ROLE.MANAGER, ROLE.STAFF] },
      { to: '/admin/bookings', label: 'Service bookings', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/e-invoices', label: 'e-Invoices', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/sales-report', label: 'Sales Report', roles: [ROLE.MANAGER, ROLE.BOSS] },
  ] },
  { group: 'M4 · Parts Consultation', items: [{ to: '/admin/consultation', label: 'Consultation Admin', roles: [ROLE.MANAGER] }] },
  { group: 'M5 · Green & Finance', items: [
    { to: '/admin/green', label: 'Green Analytics', roles: [ROLE.MANAGER, ROLE.BOSS] },
    { to: '/admin/batching', label: 'Supplier Batching', roles: [ROLE.MANAGER] },
    { to: '/admin/trade-ins', label: 'Trade-in Log', roles: [ROLE.MANAGER, ROLE.STAFF] },
  ] },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="admin-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">X1</span>
          <div><strong>Smart Moto-Hub</strong><small>X-One Motorsport</small></div>
        </div>
        <nav>
          {NAV.map((g) => {
            const items = g.items.filter((i) => i.roles.includes(user.role_id));
            if (!items.length) return null;
            const groupLabels = {
              Overview: 'Workspace',
              'M1 · Users': user.role_id === ROLE.BOSS ? 'Governance' : 'People & governance',
              'M2 · Inventory': user.role_id === ROLE.STAFF ? 'Shop-floor inventory' : 'Catalog & procurement',
              'M3 · Sales': user.role_id === ROLE.STAFF ? 'Customer service & fulfilment' : user.role_id === ROLE.BOSS ? 'Business performance' : 'Sales & service operations',
              'M4 · Parts Consultation': 'Parts assistant',
              'M5 · Green & Finance': user.role_id === ROLE.STAFF ? 'Trade-in desk' : user.role_id === ROLE.BOSS ? 'Impact & sustainability' : 'Purchasing & sustainability',
            };
            return (
              <div key={g.group} className="nav-group">
                <span className="nav-group-label">{groupLabels[g.group] ?? g.group}</span>
                {items.map((i) => i.to === '/admin/inbox'
                  ? <InboxNavLink key={i.to} to={i.to} />
                  : <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>{i.label}</NavLink>)}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="me">
            <span className="avatar">{user.full_name[0]}</span>
            <div><strong>{user.full_name}</strong><small>{({ [ROLE.MANAGER]: 'Manager', [ROLE.STAFF]: 'Staff', [ROLE.BOSS]: 'Boss' })[user.role_id] ?? 'Customer'}</small></div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => { logout(); nav('/login'); }}>Log out</button>
        </div>
      </aside>
      <main className="admin-main"><Outlet /></main>
    </div>
  );
}

export function StoreLayout() {
  const { user, logout } = useAuth();
  const { items } = useCart();
  const nav = useNavigate();
  const count = items.reduce((s, i) => s + i.quantity, 0);
  return (
    <div className="store-shell">
      <header className="store-top">
        <div className="brand">
          <span className="brand-mark">X1</span>
          <div><strong>X-One Motorsport</strong><small>Parts that fit. Guaranteed.</small></div>
        </div>
        <nav className="store-nav">
          <NavLink to="/shop" end>Shop</NavLink>
          <NavLink to="/shop/orders">My Orders</NavLink>
          <NavLink to="/shop/returns">Returns</NavLink>
          <NavLink to="/shop/bookings">My Bookings</NavLink>
          <NavLink to="/shop/book">Book Service</NavLink>
          {user?.role_id === ROLE.CUSTOMER && <InboxNavLink to="/shop/inbox" className="store-inbox-link" />}
          <NavLink to="/shop/cart" className="cart-link">Cart <span className="cart-count">{count}</span></NavLink>
        </nav>
        <div className="store-user">
          {user ? (
            <><span className="muted">Hi, {user.full_name.split(' ')[0]}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => { logout(); nav('/login'); }}>Log out</button></>
          ) : <NavLink to="/login" className="btn btn-sm">Log in</NavLink>}
        </div>
      </header>
      <main className="store-main"><Outlet /></main>
      <ChatbotPage />
      <footer className="store-foot muted">X-One Motorsport · Melaka · Paperless e-receipts help cut paper waste 🌱</footer>
    </div>
  );
}
