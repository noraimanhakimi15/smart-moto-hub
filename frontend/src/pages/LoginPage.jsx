import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';
import { users } from '../data/mock.js';
import { Field } from '../components/ui.jsx';
import { api, USE_MOCK } from '../api/client.js';

// Email authentication uses the current user API and role-based routing.
export default function LoginPage() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [phone, setPhone] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const callbackError = new URLSearchParams(window.location.hash.split('?')[1]).get('oauth_error');
  const [error, setError] = useState(callbackError === 'account_exists' ? 'This email already has an account. Sign in with your password.' : callbackError ? 'Google sign-in failed. Try again.' : '');
  const [googleAvailable, setGoogleAvailable] = useState(false);
  useEffect(() => {
    if (!USE_MOCK) api.get('/auth/providers').then(data => setGoogleAvailable(data.providers.some(p => p.id === 'google'))).catch(() => setGoogleAvailable(false));
  }, []);

  const go = (u) => {
    login(u);
    nav(u.role_id === ROLE.CUSTOMER ? '/shop' : '/admin');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (isRegistering && password !== confirmation) return setError('The passwords do not match.');
    if (!password) return setError('Enter your password.');
    setBusy(true);
    try {
      if (USE_MOCK) {
        if (isRegistering) {
          if (!fullName.trim()) throw new Error('Enter your full name.');
          go({ id: Date.now(), role_id: ROLE.CUSTOMER, full_name: fullName.trim(), email, phone, is_active: true });
        } else {
          const u = users.find((x) => x.email.toLowerCase() === email.toLowerCase() && x.is_active);
          if (!u) throw new Error('Invalid email or password.');
          go(u);
        }
      } else if (isRegistering) {
        await api.post('/users/register', { full_name: fullName, email, phone, password });
        const result = await api.post('/users/login', { email, password });
        login(result.user, result.access_token);
        nav('/shop');
      } else {
        const result = await api.post('/users/login', { email, password });
        login(result.user, result.access_token);
        nav(result.user.role_id === ROLE.CUSTOMER ? '/shop' : '/admin');
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-hero">
        <div className="brand"><span className="brand-mark">X1</span><div><strong>Smart Moto-Hub</strong><small>X-One Motorsport</small></div></div>
        <div>
          <h2>Your next ride <em>starts here.</em></h2>
          <ul>
            <li>Real-time stock, no more storeroom counting</li>
            <li>Shop motorcycle parts, book services and view receipts</li>
            <li>Parts assistant checks fit against the compatibility catalog</li>
            <li>Green analytics: fewer trips, less CO₂e</li>
          </ul>
        </div>
        <small className="muted">Workshop II · Group 2 · Track 2: SME 4.0 &amp; Green Transition</small>
      </div>

      <div className="login-form-wrap">
        <form className="login-form" onSubmit={submit}>
          <div><h1>{isRegistering ? 'Create customer account' : 'Log in'}</h1><p className="muted">Customers, staff, managers and the boss sign in here.</p></div>
          <div className="social-login-list">
            <button type="button" className="btn btn-ghost social-login-button" disabled={busy || !googleAvailable} onClick={() => window.location.assign('/api/auth/google')}>
              Continue with Google
            </button>
          </div>
          {!googleAvailable && <small id="google-login-status" className="muted">Google sign-in setup is required. Sign in with your email below.</small>}
          <div className="divider">or use email</div>
          {isRegistering && <Field label="Full name"><input required value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>}
          <Field label="Email"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></Field>
          {isRegistering && <Field label="Phone (optional)"><input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>}
          <Field label="Password"><input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete={isRegistering ? 'new-password' : 'current-password'} /></Field>
          {isRegistering && <Field label="Confirm password"><input type="password" required autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></Field>}
          {!isRegistering && <p className="center" style={{ margin: '-8px 0 0' }}><Link className="link-btn" to="/forgot-password">Forgot password?</Link></p>}
          {error && <span className="badge badge-red" role="alert">{error}</span>}
          <button className="btn btn-block" type="submit" disabled={busy}>{busy ? 'Please wait…' : isRegistering ? 'Create account' : 'Log in'}</button>
          <p className="muted center" style={{ margin: 0 }}>
            {isRegistering ? 'Already registered? ' : 'New customer? '}
            <button type="button" className="link-btn" onClick={() => { setError(''); setIsRegistering(!isRegistering); }}>{isRegistering ? 'Log in' : 'Create account'}</button>
            {' · '}<Link to="/shop" className="link-btn">Browse as guest</Link>
          </p>
          {USE_MOCK && <>
            <div className="divider">demo shortcuts (mock mode)</div>
            <div className="demo-roles">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(users[0])}>Manager</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(users[1])}>Staff</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(users[5])}>Boss</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(users[3])}>Customer</button>
            </div>
          </>}
        </form>
      </div>
    </div>
  );
}
