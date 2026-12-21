import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';
import { users } from '../data/mock.js';
import { Field } from '../components/ui.jsx';
import Logo from '../components/Logo.jsx';
import LoginArt from '../components/LoginArt.jsx';
import { api, USE_MOCK } from '../api/client.js';

// Google's own "G" mark; its colours must not be changed.
function GoogleLogo() {
  return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>;
}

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
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const offerLink = new URLSearchParams(window.location.hash.split('?')[1]).get('oauth_link') === 'google';
  const [linkGoogle, setLinkGoogle] = useState(false);
  const callbackError = new URLSearchParams(window.location.hash.split('?')[1]).get('oauth_error');
  const [error, setError] = useState(callbackError === 'callback_busy' ? 'Another local server is using the Google sign-in port. Stop the older backend, then retry Continue with Google. You can still log in with email.' : callbackError === 'account_exists' ? 'This email already has an account. Sign in with your password.' : callbackError === 'unavailable' ? 'Google is temporarily unavailable. Use email or try again later.' : callbackError ? 'Google sign-in was cancelled or could not finish. Try again or use email.' : '');
  const [googleAvailable, setGoogleAvailable] = useState(false);
  // Set after sign-up (or a blocked login) while the email is still unconfirmed.
  const [confirmFor, setConfirmFor] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!USE_MOCK) api.get('/auth/providers').then(data => setGoogleAvailable(data.providers.some(p => p.id === 'google'))).catch(() => setGoogleAvailable(false));
  }, []);

  const go = (u) => {
    login(u);
    nav(u.role_id === ROLE.CUSTOMER ? '/shop' : '/admin');
  };

  const continueWithGoogle = () => {
    if (googleAvailable) window.location.assign('/api/auth/google');
    else setError('Google login is not switched on for this server yet. Use your email and password for now.');
  };

  const resend = async (address) => {
    setBusy(true); setError('');
    try { setNote((await api.post('/users/resend-verification', { email: address })).message); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setNote(''); setUnconfirmed(false);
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
        const created = await api.post('/users/register', { full_name: fullName, email, phone, password });
        if (created.verification_required) { setConfirmFor(created.email); setPassword(''); setConfirmation(''); return; }
        const result = await api.post('/users/login', { email, password });
        login(result.user, result.access_token);
        nav('/shop');
      } else {
        const result = await api.post('/users/login', { email, password, link_google: offerLink && linkGoogle });
        login(result.user, result.access_token);
        nav(result.user.role_id === ROLE.CUSTOMER ? '/shop' : '/admin');
      }
    } catch (err) {
      setUnconfirmed(err.code === 'email_unverified');
      setError(err.message || 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-hero">
        <LoginArt />
        <Logo />
        <h2>Your next ride starts here.</h2>
      </div>

      <div className="login-form-wrap">
        {confirmFor ? <div className="login-form" role="status">
          <div><h1>Check your email</h1><p className="muted">We sent a confirmation link to <strong>{confirmFor}</strong>. Open it to activate your account, then log in. It can take a minute, and may land in spam.</p></div>
          {note && <p className="form-note">{note}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="button" className="btn btn-ghost btn-block" disabled={busy} onClick={() => resend(confirmFor)}>Send the link again</button>
          <button type="button" className="btn btn-block" onClick={() => { setConfirmFor(''); setNote(''); setError(''); setIsRegistering(false); }}>Back to log in</button>
        </div> : <form className="login-form" onSubmit={submit}>
          <div><h1>{isRegistering ? 'Create your account' : 'Log in'}</h1><p className="muted">{isRegistering ? 'Order parts, book services and collect points.' : 'One login for customers, staff, managers and the boss.'}</p></div>
          <button type="button" className="btn btn-ghost btn-block google-btn" disabled={busy} onClick={continueWithGoogle}><GoogleLogo />Continue with Google</button>
          <div className="divider">or use email</div>
          {isRegistering && <Field label="Full name"><input required value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>}
          <Field label="Email"><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></Field>
          {isRegistering && <Field label="Phone (optional)"><input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>}
          <Field label="Password"><span className="password-box"><input type={showPassword ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete={isRegistering ? 'new-password' : 'current-password'} /><button type="button" aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></span></Field>
          {isRegistering && <Field label="Confirm password"><input type={showPassword ? 'text' : 'password'} required autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></Field>}
          {offerLink && !isRegistering && <div role="status">
            <p>Already registered. Enter the same email and your Smart Moto-Hub password within 5 minutes to link Google.</p>
            <label><input type="checkbox" style={{ width: 'auto' }} checked={linkGoogle} onChange={e => setLinkGoogle(e.target.checked)} /> Link Google for future sign-ins</label>
          </div>}
          {!isRegistering && <p className="login-forgot"><Link className="link-btn" to="/forgot-password">Forgot password?</Link></p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {unconfirmed && <button type="button" className="link-btn" disabled={busy} onClick={() => resend(email)}>Send a new confirmation link</button>}
          {note && <p className="form-note">{note}</p>}
          <button className="btn btn-block" type="submit" disabled={busy}>{busy ? 'Please wait…' : isRegistering ? 'Create account' : 'Log in'}</button>
          <p className="login-switch">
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
        </form>}
      </div>
    </div>
  );
}
