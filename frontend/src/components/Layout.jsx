import ShopGuide from './ShopGuide.jsx';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';
import { useCart } from '../context/cart.js';
import { api } from '../api/client.js';
import Logo from './Logo.jsx';
import Icon from './icons.jsx';
import DialogHost from './DialogHost.jsx';
import ChatbotPage from '../modules/m4_chatbot/ChatbotPage.jsx';

function InboxNavLink({ to, className = 'nav-link', label = 'Inbox', icon }) {
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    const refresh = () => api.get('/notifications').then((rows) => { if (active) setUnread(rows.filter((row) => !row.read_at).length); }).catch(() => {});
    refresh();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('smh-inbox-read', refresh); // sent by InboxPage so the count drops straight away
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('smh-inbox-read', refresh); };
  }, [user]);
  return <NavLink to={to} className={({ isActive }) => `${className} ${isActive ? 'active' : ''}`}>{icon && <Icon name={icon} />}{label}{unread > 0 && <span className="inbox-nav-count">{unread > 99 ? '99+' : unread}</span>}</NavLink>;
}

// Sidebar entries grouped by module. `roles` = who can see it.
const NAV = [
  { group: 'Overview', items: [{ to: '/admin', icon: 'dashboard', label: 'Dashboard', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS], end: true }, { to: '/admin/inbox', label: 'Inbox', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS] }] },
  { group: 'M1 · Users', items: [
    { to: '/admin/users', icon: 'users', label: 'Users & Roles', roles: [ROLE.MANAGER] },
    { to: '/admin/audit-log', icon: 'log', label: 'Audit Log', roles: [ROLE.MANAGER] },
  ] },
  { group: 'M2 · Inventory', items: [
    { to: '/admin/products', icon: 'parts', label: 'Products', roles: [ROLE.MANAGER] },
    { to: '/admin/stock-movements', icon: 'movement', label: 'Stock Movements', roles: [ROLE.MANAGER] },
    { to: '/admin/suppliers', icon: 'supplier', label: 'Suppliers', roles: [ROLE.MANAGER] },
  ] },
  { group: 'M3 · Sales', items: [
    { to: '/admin/pos', icon: 'pos', label: 'Point of sale', roles: [ROLE.STAFF] },
    { to: '/admin/pos', icon: 'pos', label: 'Counter Sales', roles: [ROLE.MANAGER] },
    { to: '/admin/orders', icon: 'orders', label: 'Orders', roles: [ROLE.MANAGER, ROLE.STAFF] },
      { to: '/admin/returns', icon: 'returns', label: 'Returns & refunds', roles: [ROLE.MANAGER, ROLE.STAFF] },
      { to: '/admin/bookings', icon: 'bookings', label: 'Service bookings', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/receipts', icon: 'receipt', label: 'Receipts', roles: [ROLE.MANAGER, ROLE.STAFF] },
    { to: '/admin/reports', icon: 'inbox', label: 'Customer reports', roles: [ROLE.BOSS] },
    { to: '/admin/sales-report', icon: 'report', label: 'Sales Report', roles: [ROLE.MANAGER, ROLE.STAFF, ROLE.BOSS] },
  ] },
  { group: 'M4 · Parts Consultation', items: [{ to: '/admin/consultation', icon: 'chat', label: 'Consultation Admin', roles: [ROLE.MANAGER] }] },
  { group: 'M5 · Green & Finance', items: [
    { to: '/admin/green', icon: 'green', label: 'Green Analytics', roles: [ROLE.MANAGER, ROLE.BOSS] },
    { to: '/admin/batching', icon: 'batch', label: 'Restock Orders', roles: [ROLE.MANAGER] },
    { to: '/admin/trade-ins', icon: 'inspect', label: 'Inspection desk', roles: [ROLE.STAFF] },
    { to: '/admin/trade-ins', icon: 'inspect', label: 'Trade-in review', roles: [ROLE.MANAGER] },
  ] },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [openOn, setOpenOn] = useState(null); // phone menu: remembers the page it was opened on, so it closes after navigating
  const [query, setQuery] = useState('');
  const [folded, setFolded] = useState({});
  const match = i => i.roles.includes(user.role_id) && i.label.toLowerCase().includes(query.trim().toLowerCase());
  const menuOpen = openOn === pathname;
  return (
    <div className={`admin-shell ${menuOpen ? 'menu-open' : ''}`}>
      <header className="admin-topbar">
        <button type="button" className="menu-btn" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setOpenOn(menuOpen ? null : pathname)}><Icon name={menuOpen ? 'close' : 'menu'} size={24} /></button>
        <Logo />
      </header>
      <div className="menu-shade" onClick={() => setOpenOn(null)} />
      <aside className="sidebar">
        <Logo>Smart Moto-Hub</Logo>
        <nav onClick={event => { if (event.target.closest('a')) { setOpenOn(null); setQuery(''); } }}>
          <input type="search" className="nav-search" placeholder="Find a page" aria-label="Find a page" value={query} onChange={e => setQuery(e.target.value)} />
          {!NAV.some(g => g.items.some(match)) && <button className="nav-fold" onClick={() => setQuery('')}>No matching pages · Clear search</button>}
          {NAV.map((g) => {
            const items = g.items.filter(match);
            if (!items.length) return null;
            const expanded = !!query || !folded[g.group];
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
                <button className="nav-fold" disabled={!!query} aria-expanded={expanded}
                  onClick={() => setFolded({...folded, [g.group]: expanded})}>{groupLabels[g.group] ?? g.group}<span aria-hidden="true">{expanded ? '−' : '+'}</span></button>
                {expanded && items.map((i) => i.to === '/admin/inbox'
                  ? <InboxNavLink key={i.to} to={i.to} icon="inbox" />
                  : <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon name={i.icon} />{i.label}</NavLink>)}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="me">
            <span className="avatar">{user.full_name[0]}</span>
            <div><strong>{user.full_name}</strong><small>{({ [ROLE.MANAGER]: 'Manager', [ROLE.STAFF]: 'Staff', [ROLE.BOSS]: 'Boss' })[user.role_id] ?? 'Customer'}</small></div>
          </div>
          <button className="logout-btn" title="Log out" aria-label="Log out" onClick={() => { logout(); nav('/login'); }}><Icon name="logout" /></button>
        </div>
      </aside>
      <main className="admin-main"><ShopGuide key={user.id} user={user} home={pathname === '/admin'} role={user.role_id === ROLE.STAFF ? 'Staff' : user.role_id === ROLE.BOSS ? 'Boss' : 'Manager'} /><Outlet /></main>
      <DialogHost />
    </div>
  );
}

export function StoreLayout() {
  const { user, logout } = useAuth();
  const { items } = useCart();
  const nav = useNavigate();
  const { pathname, search } = useLocation();
  const usedParts = new URLSearchParams(search).get('browse') === 'used';
  const tab = (active) => (pathname === '/shop' && active ? 'active' : '');
  const count = items.reduce((s, i) => s + i.quantity, 0);
  return (
    <div className="store-shell">
      <header className="store-top">
        <Logo>Parts &amp; workshop</Logo>
        <nav className="store-nav" aria-label="Shop and workshop">
          <Link to="/shop" className={tab(!usedParts)}>Shop</Link>
          <Link to="/shop?browse=used" className={tab(usedParts)}>Second-hand</Link>
          <NavLink to="/shop/book">Book service</NavLink>
          <NavLink to="/shop/cart">Cart <span className="cart-count">{count}</span></NavLink>
        </nav>
        <nav className="store-nav personal-nav" aria-label="Personal account">
          {user?.role_id === ROLE.CUSTOMER && <>
            <NavLink to="/shop/orders">My Orders</NavLink>
            <NavLink to="/shop/bookings">My Bookings</NavLink>
            <InboxNavLink to="/shop/inbox" label="Notifications" className="store-inbox-link" />
            <NavLink to="/shop/account">My account</NavLink>
          </>}
          {user && user.role_id !== ROLE.CUSTOMER && <NavLink to="/admin">Dashboard</NavLink>}
          {user
            ? <button className="header-signout" onClick={() => { logout(); nav('/login'); }}>Log out</button>
            : <NavLink to="/login">Log in</NavLink>}
        </nav>
      </header>
      <ShopGuide key={user?.id || "guest"} user={user?.role_id === ROLE.CUSTOMER ? user : null} home={pathname === '/shop' && !search} />
      <main className="store-main"><Outlet /></main>
      <DialogHost />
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
