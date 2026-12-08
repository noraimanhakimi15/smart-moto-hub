import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Card, Field } from '../components/ui.jsx';
import { api } from '../api/client.js';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api.post('/users/reset-password', { token, password });
      setComplete(true);
    } catch (cause) {
      setError(cause.message || 'This password reset link is invalid or has expired.');
    } finally {
      setBusy(false);
    }
  };

  let content;
  if (complete) {
    content = (
      <>
        <output className="badge badge-green" aria-live="polite">Your password has been updated.</output>
        <p><Link className="btn" to="/login">Return to login</Link></p>
      </>
    );
  } else if (!token) {
    content = (
      <>
        <p className="booking-error" role="alert">This reset link is missing or invalid. Request a new one to continue.</p>
        <Link className="btn" to="/forgot-password">Request a reset link</Link>
      </>
    );
  } else {
    content = (
      <form onSubmit={submit}>
        <p className="muted">Choose a new password with at least 8 characters. This reset link can only be used once.</p>
        <Field label="New password">
          <input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
        <Field label="Confirm new password">
          <input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        </Field>
        {error && <p className="booking-error" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
      </form>
    );
  }

  return <main className="store-main"><Card title="Reset your password">{content}</Card></main>;
}
