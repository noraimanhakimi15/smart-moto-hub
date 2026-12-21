import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import { api } from '../api/client.js';

// Opened from the confirmation email: confirms the address, then sends the customer to log in.
export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState(token ? { busy: true } : { error: 'Open the complete link from your confirmation email.' });
  const sent = useRef(false);
  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true; // React's dev mode runs effects twice; the link must be used once
    api.post('/users/verify-email', { token })
      .then(result => setState({ message: result.message }))
      .catch(err => setState({ error: err.message }));
  }, [token]);
  return <main className="recovery-page"><div className="login-form">
    <Logo />
    <h1>{state.busy ? 'Confirming your email…' : state.message ? 'Email confirmed' : 'Link not valid'}</h1>
    {state.message && <p role="status">{state.message}</p>}
    {state.error && <p role="alert" className="form-error">{state.error}</p>}
    {!state.busy && <Link to="/login" className="btn btn-block">Go to log in</Link>}
  </div></main>;
}
