import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';
import { users } from '../data/mock.js';
import { Field } from '../components/ui.jsx';
import { api, USE_MOCK } from '../api/client.js';

const SOCIAL_PROVIDERS = [
  { id: 'google', label: 'Google' },
];
const OAUTH_BASE = (import.meta.env.VITE_OAUTH_BASE_URL ?? window.location.origin).replace(/\/$/, '');

// Module 1 (login). Real version: POST /api/auth/login -> Flask checks password_hash.
export default function LoginPage() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => {
    const query = window.location.hash.split('?')[1] ?? '';
    const oauthError = new URLSearchParams(query).get('oauth_error');
    if (oauthError === 'account_exists') {
      return 'An account already uses this email. Sign in with its existing password; automatic account linking is not supported.';
    }
    return oauthError
      ? 'Social sign-in could not be completed. Please try again or use email and password.'
      : '';
  });
  const [notice, setNotice] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [configuredProviders, setConfiguredProviders] = useState([]);

  useEffect(() => {
    if (!USE_MOCK) {
      api.get('/auth/providers')
        .then((result) => setConfiguredProviders(result.providers ?? []))
        .catch(() => setConfiguredProviders([]));
    }
  }, []);

  const go = (u) => {
    login(u);
    nav(u.role_id === ROLE.CUSTOMER ? '/shop' : '/admin');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setNeedsVerification(false);
    setVerificationSent(false);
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
        const result = await api.post('/users/register', { full_name: fullName, email, phone, password });
        setIsRegistering(false);
        setNotice(result.message || 'Check your email for a verification link before signing in.');
      } else {
        const result = await api.post('/users/login', { email, password });
        login(result.user, result.access_token);
        nav(result.user.role_id === ROLE.CUSTOMER ? '/shop' : '/admin');
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
      const lowerMessage = (err.message || '').toLowerCase();
      setNeedsVerification(lowerMessage.includes('verify your email') || lowerMessage.includes('verification email'));
    } finally {
      setBusy(false);
    }
  };

  const resendVerification = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api.post('/users/resend-verification', { email });
      setVerificationSent(true);
      setNotice(result.message);
    } catch (err) {
      setError(err.message || 'Could not resend the verification link.');
    } finally {
      setBusy(false);
    }
  };

  const startSocialLogin = (provider) => {
    window.location.assign(`${OAUTH_BASE}/api/auth/${provider}`);
  };

  return (
    <div className="login-page">
      <div className="login-hero">
        <div className="brand"><span className="brand-mark">X1</span><div><strong>Smart Moto-Hub</strong><small>X-One Motorsport</small></div></div>
        <div>
          <h2>Run the shop, <em>not the paperwork.</em></h2>
          <ul>
            <li>Real-time stock, no more storeroom counting</li>
            <li>POS sales, online orders and digital invoice records</li>
            <li>Parts assistant checks fit against the compatibility catalog</li>
            <li>Green analytics: fewer trips, less CO₂e</li>
          </ul>
        </div>
        <small className="muted">Parts, service and smarter shop operations</small>
      </div>

      <div className="login-form-wrap">
        <form className="login-form" onSubmit={submit}>
          <div><h1>{isRegistering ? 'Create customer account' : 'Log in'}</h1><p className="muted">Admin, staff and customers use the same login.</p></div>
          <div className="social-login-list">
            {SOCIAL_PROVIDERS.map((provider) => {
              const isConfigured = configuredProviders.some((item) => item.id === provider.id);
              return (
                <button
                  key={provider.id}
                  type="button"
                  className="btn btn-ghost social-login-button"
                  disabled={busy || !isConfigured}
                  title={isConfigured ? `Continue with ${provider.label}` : `${provider.label} sign-in needs OAuth app credentials`}
                  onClick={() => startSocialLogin(provider.id)}
                >
                  Continue with {provider.label}{!isConfigured && !USE_MOCK ? ' (setup required)' : ''}
                </button>
              );
            })}
          </div>
          {!USE_MOCK && configuredProviders.length === 0 && (
            <small className="muted">Social sign-in appears when its OAuth credentials are configured by the administrator.</small>
          )}
          <div className="divider">or use email</div>
          {isRegistering && <Field label="Full name"><input required value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>}
          <Field label="Email"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></Field>
          {isRegistering && <Field label="Phone (optional)"><input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>}
          <Field label="Password"><input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete={isRegistering ? 'new-password' : 'current-password'} /></Field>
          {!isRegistering && <p className="center" style={{ margin: '-8px 0 0' }}><Link to="/forgot-password" className="link-btn">Forgot password?</Link></p>}
          {error && <span className="badge badge-red">{error}</span>}
          {notice && <span className="badge badge-green" role="status">{notice}</span>}
          {needsVerification && !verificationSent && (
            <button type="button" className="link-btn" disabled={busy || !email} onClick={resendVerification}>
              Resend verification email
            </button>
          )}
          <button className="btn btn-block" type="submit" disabled={busy}>{busy ? 'Please wait…' : isRegistering ? 'Create account' : 'Log in'}</button>
          <p className="muted center" style={{ margin: 0 }}>
            {isRegistering ? 'Already registered? ' : 'New customer? '}
            <button type="button" className="link-btn" onClick={() => { setError(''); setNotice(''); setNeedsVerification(false); setIsRegistering(!isRegistering); }}>{isRegistering ? 'Log in' : 'Create account'}</button>
            {' · '}<Link to="/shop" className="link-btn">Browse as guest</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
