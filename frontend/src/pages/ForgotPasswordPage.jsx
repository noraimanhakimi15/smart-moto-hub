import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Field } from '../components/ui.jsx';
import { api } from '../api/client.js';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSubmitted(false);
    try {
      await api.post('/users/forgot-password', { email });
      setSubmitted(true);
    } catch (cause) {
      setError(cause.message || 'Could not submit the password reset request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="store-main">
      <Card title="Forgot your password?">
        <p className="muted">Enter the email address on your account. If it matches an active account, we’ll email a reset link.</p>
        <form onSubmit={submit}>
          <Field label="Email">
            <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          {error && <p className="booking-error" role="alert">{error}</p>}
          {submitted && <output className="badge badge-green" aria-live="polite">If an active account uses that email, a password reset link will be sent shortly.</output>}
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
        <p className="muted"><Link className="link-btn" to="/login">Back to login</Link></p>
      </Card>
    </main>
  );
}
