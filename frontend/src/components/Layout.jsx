import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';
import { useCart } from '../context/cart.js';
import { api } from '../api/client.js';
import ChatbotPage from '../modules/m4_chatbot/ChatbotPage.jsx';

function InboxNavLink({ to, className = 'nav-link', label = 'Inbox' }) {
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
  return <NavLink to={to} className={({ isActive }) => `${className} ${isActive ? 'active' : ''}`}>{label}{unread > 0 && <span className="inbox-nav-count">{unread > 99 ? '99+' : unread}</span>}</NavLink>;
}

// Sidebar entries grouped by module. `roles` = who can see it.
const NAV = [
  { group: 'Overview', items: [{ to: '/admin', label: 'Dashboard', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS], end: true }, { to: '/admin/inbox', label: 'Inbox', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS] }] },
  { group: 'M1 · Users', items: [
    { to: '/admin/users', label: 'Users & Roles', roles: [ROLE.MANAGER] },
    { to: '/admin/audit-log', label: 'Audit Log', roles: [ROLE.MANAGER] },
  ] },
  { group: 'M2 · Inventory', items: [
    { to: '/admin/products', label: 'Products', roles: [ROLE.MANAGER] },
    { to: '/admin/stock-movements', label: 'Stock Movements', roles: [ROLE.MANAGER] },
    { to: '/admin/suppliers', label: 'Suppliers', roles: [ROLE.MANAGER] },
  ] },
  { group: 'M3 · Sales', items: [
    { to: '/admin/pos', label: 'Point of sale', roles: [ROLE.STAFF] },
    { to: '/admin/pos', label: 'POS oversight', roles: [ROLE.MANAGER] },
    { to: '/admin/orders', label: 'Orders', roles: [ROLE.MANAGER, ROLE.STAFF] },
      { to: '/admin/returns', label: 'Returns & refunds', roles: [ROLE.MANAGER, ROLE.STAFF] },
      { to: '/admin/bookings', label: 'Service bookings', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/receipts', label: 'Receipts', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/sales-report', label: 'Sales Report', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS] },
  ] },
  { group: 'M4 · Parts Consultation', items: [{ to: '/admin/consultation', label: 'Consultation Admin', roles: [ROLE.MANAGER] }] },
  { group: 'M5 · Green & Finance', items: [
    { to: '/admin/green', label: 'Green Analytics', roles: [ROLE.MANAGER, ROLE.BOSS] },
    { to: '/admin/batching', label: 'Supplier Batching', roles: [ROLE.MANAGER] },
    { to: '/admin/trade-ins', label: 'Inspection desk', roles: [ROLE.STAFF] },
    { to: '/admin/trade-ins', label: 'Trade-in review', roles: [ROLE.MANAGER] },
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
          <div><strong>X-One Motorsport</strong><small>Parts &amp; workshop</small></div>
        </div>
        <nav className="store-nav" aria-label="Shop and workshop">
          <NavLink to="/shop" end>Shop</NavLink>
          <NavLink to="/shop?browse=used" className="market-link">Second-hand</NavLink>
          <NavLink to="/shop/book">Book service</NavLink>
          <NavLink to="/shop/cart">Cart <span className="cart-count">{count}</span></NavLink>
        </nav>
        <nav className="store-nav personal-nav" aria-label="Personal account">
          {user?.role_id === ROLE.CUSTOMER && <>
            <InboxNavLink to="/shop/inbox" label="Notifications" className="store-inbox-link" />
            <NavLink to="/shop/account">My account</NavLink>
          </>}
          {user && user.role_id !== ROLE.CUSTOMER && <NavLink to="/admin">Dashboard</NavLink>}
          {user
            ? <button className="header-signout" onClick={() => { logout(); nav('/login'); }}>Log out</button>
            : <NavLink to="/login">Log in</NavLink>}
        </nav>
      </header>
      <main className="store-main"><Outlet /></main>
      <ChatbotPage />
      <footer className="store-foot">
        <div className="store-foot-inner">
          <section className="store-foot-brand"><strong>X-One Motorsport</strong><p>Motorcycle parts, fitment help and workshop services for riders in Melaka.</p><span>Shop online or book a service appointment.</span></section>
          <section><h2>Shop</h2><NavLink to="/shop">All motorcycle parts</NavLink><NavLink to="/shop?browse=promo">Promotions</NavLink><NavLink to="/shop?browse=new">New arrivals</NavLink><NavLink to="/shop/book">Book installation</NavLink></section>
          <section><h2>Your account</h2><NavLink to="/shop/orders">Order history</NavLink><NavLink to="/shop/bookings">Service history</NavLink><NavLink to="/shop/inbox">Inbox</NavLink></section>
          <section><h2>Visit X-One</h2><p>Melaka, Malaysia</p><p>For current opening hours and directions, contact the shop directly.</p><span>Paperless e-receipts help reduce paper waste 🌱</span></section>
        </div>
        <div className="store-foot-bottom">© {new Date().getFullYear()} X-One Motorsport · Smart Moto-Hub</div>
      </footer>
    </div>
  );
}
