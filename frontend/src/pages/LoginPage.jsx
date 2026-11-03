import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';
import { users } from '../data/mock.js';
import { Field } from '../components/ui.jsx';

// Module 1 (login). Real version: POST /api/auth/login -> Flask checks password_hash.
export default function LoginPage() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const go = (u) => {
    login(u);
    nav(u.role_id === ROLE.CUSTOMER ? '/shop' : '/admin');
  };

  const submit = (e) => {
    e.preventDefault();
    const u = users.find((x) => x.email === email && x.is_active);
    if (!u || !password) return setError('Invalid email or password.');
    go(u);
  };

  return (
    <div className="login-page">
      <div className="login-hero">
        <div className="brand"><span className="brand-mark">X1</span><div><strong>Smart Moto-Hub</strong><small>X-One Motorsport</small></div></div>
        <div>
          <h2>Run the shop, <em>not the paperwork.</em></h2>
          <ul>
            <li>Real-time stock, no more storeroom counting</li>
            <li>POS + online store with FPX and e-invoices</li>
            <li>AI mechanic that only recommends parts that fit</li>
            <li>Green analytics: fewer trips, less CO₂e</li>
          </ul>
        </div>
        <small className="muted">Workshop II · Group 2 · Track 2: SME 4.0 &amp; Green Transition</small>
      </div>

      <div className="login-form-wrap">
        <form className="login-form" onSubmit={submit}>
          <div><h1>Log in</h1><p className="muted">Admin, staff and customers use the same login.</p></div>
          <Field label="Email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></Field>
          <Field label="Password"><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" /></Field>
          {error && <span className="badge badge-red">{error}</span>}
          <button className="btn btn-block" type="submit">Log in</button>
          <p className="muted center" style={{ margin: 0 }}>New customer? <a className="link-btn">Create account</a> · <Link to="/shop" className="link-btn">Browse as guest</Link></p>
          <div className="divider">demo shortcuts (mock mode)</div>
          <div className="demo-roles">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(users[0])}>Admin</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(users[1])}>Staff</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(users[3])}>Customer</button>
          </div>
        </form>
      </div>
    </div>
  );
}
