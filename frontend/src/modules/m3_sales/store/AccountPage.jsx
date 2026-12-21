import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, Field, PageHeader, Table } from '../../../components/ui.jsx';
import { useAuth } from '../../../context/auth.js';
import { api } from '../../../api/client.js';
import { ask, toast } from '../../../components/dialog.js';
import { rm, when } from '../../../hooks/useApi.js';

const EMPTY_ADDRESS = { label: 'Home', recipient_name: '', phone: '', address_line: '', city: '', state: 'Melaka', postcode: '', is_default: false };

export default function AccountPage() {
  const [params, setParams] = useSearchParams();
  const sections = { profile: 'Profile', security: 'Password', addresses: 'Addresses', points: 'Points', history: 'Purchase & service history', close: 'Delete account' };
  const section = Object.hasOwn(sections, params.get('section')) ? params.get('section') : 'profile';
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const [closeEmail, setCloseEmail] = useState('');
  const [profile, setProfile] = useState({ full_name: user?.full_name ?? '', phone: user?.phone ?? '' });
  const [addresses, setAddresses] = useState([]);
  const [points, setPoints] = useState({ balance: null, transactions: [] });
  const [orders, setOrders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [returns, setReturns] = useState([]);
  const [password, setPassword] = useState({ current_password: '', new_password: '' });
  const [address, setAddress] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const reload = async () => {
    const [a, p, o, b, r] = await Promise.all([api.get('/users/me/addresses'), api.get('/users/me/points'), api.get('/orders'), api.get('/bookings'), api.get('/returns')]);
    setAddresses(Array.isArray(a) ? a : []); setPoints(p?.balance !== undefined ? p : { balance: 0, transactions: [] });
    setOrders((Array.isArray(o) ? o : []).filter((row) => row.customer_id === user?.id));
    setBookings((Array.isArray(b) ? b : []).filter((row) => row.customer_id === user?.id));
    setReturns((Array.isArray(r) ? r : []).filter((row) => row.customer_id === user?.id));
  };
  useEffect(() => {
    let active = true;
    Promise.all([api.get('/users/me/addresses'), api.get('/users/me/points'), api.get('/orders'), api.get('/bookings'), api.get('/returns')])
      .then(([a, p, o, b, r]) => {
        if (!active) return;
        setAddresses(Array.isArray(a) ? a : []); setPoints(p?.balance !== undefined ? p : { balance: 0, transactions: [] });
        setOrders((Array.isArray(o) ? o : []).filter((row) => row.customer_id === user?.id));
        setBookings((Array.isArray(b) ? b : []).filter((row) => row.customer_id === user?.id));
        setReturns((Array.isArray(r) ? r : []).filter((row) => row.customer_id === user?.id));
      }).catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [user?.id]);

  const saveProfile = async (event) => {
    event.preventDefault(); setError(''); setNotice('');
    try { const updated = await api.put('/users/me', profile); login(updated, sessionStorage.getItem('smh_token')); setProfile({ full_name: updated.full_name, phone: updated.phone ?? '' }); setNotice('Account details saved.'); }
    catch (e) { setError(e.message); }
  };
  const changePassword = async (event) => {
    event.preventDefault(); setError(''); setNotice('');
    try {
      const result = await api.post('/users/me/password', password);
      if (result.access_token) login(user, result.access_token);
      setPassword({ current_password: '', new_password: '' }); setNotice('Password updated.'); }
    catch (e) { setError(e.message); }
  };
  const saveAddress = async (event) => {
    event.preventDefault(); setError('');
    try { if (address.id) await api.put(`/users/me/addresses/${address.id}`, address); else await api.post('/users/me/addresses', address); setAddress(null); await reload(); }
    catch (e) { setError(e.message); }
  };
  const deleteAccount = async (event) => {
    event.preventDefault(); setError('');
    if (!await ask({ title: 'Delete your account for good?', message: 'You will be signed out and cannot log in again with this account. This cannot be undone.', confirm: 'Delete my account', danger: true })) return;
    try {
      await api.post('/users/me/delete', { confirm_email: closeEmail });
      logout(); toast('Your account has been deleted.'); navigate('/shop');
    } catch (e) { setError(e.message); }
  };
  const removeAddress = async (row) => { if (!await ask({ title: `Remove ${row.label} address?`, confirm: 'Remove address', danger: true })) return; try { await api.del(`/users/me/addresses/${row.id}`); await reload(); } catch (e) { setError(e.message); } };

  return <>
    <PageHeader actions={<Link className="btn" to="/shop/reports">Report a problem</Link>} title="My account" subtitle="Manage your profile, delivery details, points and recent activity." />
    {notice && <p className="account-notice">{notice}</p>}{error && <p className="account-error" role="alert">{error}</p>}
    <div className="account-workspace">
      <nav aria-label="Account settings" className="account-sections">
        {Object.entries(sections).map(([key, label]) => <button type="button" key={key}
          aria-current={section === key ? 'page' : undefined}
          onClick={() => { setParams({ section: key }); setError(''); setNotice(''); }}>{label}</button>)}
      </nav>
      <div className="account-content">
      {section === 'profile' && <Card title="Account details"><form onSubmit={saveProfile} className="account-form"><Field label="Full name"><input required maxLength="100" value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} /></Field><Field label="Email"><input value={user?.email ?? ''} readOnly /></Field><Field label="Phone"><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></Field><button className="btn">Save details</button></form></Card>}
      {section === 'security' && <Card title="Change password"><form onSubmit={changePassword} className="account-form"><Field label="Current password"><input type="password" autoComplete="current-password" required value={password.current_password} onChange={(e) => setPassword({ ...password, current_password: e.target.value })} /></Field><Field label="New password"><input type="password" autoComplete="new-password" minLength="8" required value={password.new_password} onChange={(e) => setPassword({ ...password, new_password: e.target.value })} /></Field><small className="muted">Use at least 8 characters.</small><button className="btn">Update password</button></form></Card>}
      {section === 'close' && <Card title="Delete account"><form onSubmit={deleteAccount} className="account-form">
        <p>Deleting your account removes your name, email, phone number and saved addresses, and you will no longer be able to log in. Any X-One points you have left are lost.</p>
        <p className="muted">The shop keeps the records of past purchases (amounts and items, without your details) because they are needed for its sales and tax records. Orders, bookings or returns that are still in progress must be finished first.</p>
        <Field label={`Type your email (${user?.email}) to confirm`}><input type="email" required autoComplete="off" value={closeEmail} onChange={(e) => setCloseEmail(e.target.value)} /></Field>
        <button className="btn btn-danger" disabled={closeEmail.trim().toLowerCase() !== (user?.email ?? '').toLowerCase()}>Delete my account</button>
      </form></Card>}
      {section === 'points' && <Card title="X-One points" actions={<strong className="account-points">{points.balance === null ? 'Loading…' : `${points.balance} pts`}</strong>}><p className="muted">Earn 1 point per whole RM1 paid for items after discounts. Redeem purchase and trade-in points at checkout: 100 points = RM1.</p><Table empty="No points activity yet." columns={[{ key: 'created_at', label: 'Date', render: (r) => when(r.created_at) }, { key: 'reason', label: 'Activity' }, { key: 'points', label: 'Points', align: 'right' }]} rows={points.transactions ?? []} /></Card>}
      {section === 'addresses' && <Card title="Saved delivery addresses" actions={<button className="btn btn-sm" onClick={() => setAddress({ ...EMPTY_ADDRESS })}>+ Add address</button>}>
        <div className="saved-address-list">{addresses.length ? addresses.map((row) => <div className="saved-address" key={row.id}><div><strong>{row.label}{row.is_default ? ' · Default' : ''}</strong><div>{row.recipient_name} · {row.phone}</div><small>{row.address_line}, {row.city}, {row.state} {row.postcode}</small></div><div className="row-actions"><button className="link-btn" onClick={() => setAddress({ ...row })}>Edit</button><button className="link-btn danger" onClick={() => removeAddress(row)}>Remove</button></div></div>) : <p className="muted">Save an address for a quicker delivery checkout.</p>}</div>
      </Card>}
      {section === 'history' && <Card title="Order and service history" actions={<div className="row-actions"><Link className="link-btn" to="/shop/orders">All orders</Link><Link className="link-btn" to="/shop/bookings">All bookings</Link><Link className="link-btn" to="/shop/returns">All returns</Link></div>}>
        <Table empty="No orders yet." columns={[{ key: 'id', label: 'Order', render: (r) => `ORD-${r.id}` }, { key: 'created_at', label: 'Date', render: (r) => when(r.created_at) }, { key: 'status', label: 'Status' }, { key: 'total_amount', label: 'Total', align: 'right', render: (r) => rm(r.total_amount) }]} rows={orders.slice().sort((a, b) => b.id - a.id).slice(0, 5)} />
        <h3 className="account-subhead">Recent bookings</h3><Table empty="No service bookings yet." columns={[{ key: 'id', label: 'Booking', render: (r) => `BK-${r.id}` }, { key: 'service_type', label: 'Service' }, { key: 'requested_at', label: 'Requested' }, { key: 'status', label: 'Status' }]} rows={bookings.slice().sort((a, b) => b.id - a.id).slice(0, 5)} />
        <h3 className="account-subhead">Returns & refunds</h3><Table empty="No return requests." columns={[{ key: 'id', label: 'Request', render: (r) => `RET-${r.id}` }, { key: 'created_at', label: 'Date', render: (r) => when(r.created_at) }, { key: 'status', label: 'Status' }, { key: 'staff_note', label: 'Shop response', render: r => r.staff_note || '—' }, { key: 'refund_amount', label: 'Refund', render: (r) => rm(r.refund_amount) }]} rows={returns.slice().sort((a, b) => b.id - a.id).slice(0, 5)} />
      </Card>}
    </div>
    </div>
    {address && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAddress(null); }}><section className="modal account-address-modal" role="dialog" aria-modal="true" aria-label="Delivery address"><header className="modal-head"><strong>{address.id ? 'Edit address' : 'Add delivery address'}</strong><button className="icon-btn" onClick={() => setAddress(null)} aria-label="Close">×</button></header><form onSubmit={saveAddress} className="account-form modal-body"><div className="form-grid"><Field label="Label"><input required value={address.label} onChange={(e) => setAddress({ ...address, label: e.target.value })} /></Field><Field label="Recipient"><input required value={address.recipient_name} onChange={(e) => setAddress({ ...address, recipient_name: e.target.value })} /></Field><Field label="Phone"><input required value={address.phone} onChange={(e) => setAddress({ ...address, phone: e.target.value })} /></Field><Field label="Postcode"><input required value={address.postcode} onChange={(e) => setAddress({ ...address, postcode: e.target.value })} /></Field><div className="full"><Field label="Address"><input required value={address.address_line} onChange={(e) => setAddress({ ...address, address_line: e.target.value })} /></Field></div><Field label="City"><input required value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} /></Field><Field label="State"><input required value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} /></Field></div><label className="address-default"><input type="checkbox" checked={!!address.is_default} onChange={(e) => setAddress({ ...address, is_default: e.target.checked })} /> Set as default address</label><footer className="modal-foot"><button type="button" className="btn btn-ghost" onClick={() => setAddress(null)}>Cancel</button><button className="btn">Save address</button></footer></form></section></div>}
  </>;
}
