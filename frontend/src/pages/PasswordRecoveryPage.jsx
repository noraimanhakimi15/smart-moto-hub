import Logo from '../components/Logo.jsx';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Field } from '../components/ui.jsx';
import { api } from '../api/client.js';

export default function PasswordRecoveryPage({ reset = false }) {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (reset && password !== confirm) { setError('The passwords do not match.'); return; }
    setBusy(true);
    try {
      const result = reset
        ? await api.post('/users/reset-password', { token, password })
        : await api.post('/users/forgot-password', { email });
      setMessage(result.message);
      setPassword(''); setConfirm('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main className="recovery-page"><form className="login-form" onSubmit={submit}>
    <Logo>Smart Moto-Hub</Logo>
    <h1>{reset ? 'Choose a new password' : 'Forgot your password?'}</h1>
    {message ? <p role="status">{message}</p> : reset && !token ? <p role="alert">Open the complete link in your recovery email.</p> : <>
      {reset ? <>
        <Field label="New password"><input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></Field>
        <Field label="Confirm new password"><input type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} /></Field>
      </> : <><p>Enter your customer account email to receive a password reset link.</p>
        <Field label="Email"><input required type="email" autoComplete="email" maxLength={120} value={email} onChange={e => setEmail(e.target.value)} /></Field></>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="btn btn-block" disabled={busy}>{busy ? 'Please wait…' : reset ? 'Save new password' : 'Send reset link'}</button>
    </>}
    {reset && !message && <Link to="/forgot-password" className="link-btn">Request another link</Link>}
    <Link to="/login" className="link-btn">Back to login</Link>
  </form></main>;
}
