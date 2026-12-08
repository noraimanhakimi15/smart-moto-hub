import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';

function readVerificationToken() {
  const query = window.location.hash.split('?')[1] ?? '';
  return new URLSearchParams(query).get('token');
}

export default function VerifyEmailPage() {
  const [token] = useState(readVerificationToken);
  const [status, setStatus] = useState(() => token
    ? { loading: true, message: 'Verifying your email…', verified: false }
    : { loading: false, message: 'This verification link is missing its token.', verified: false });

  useEffect(() => {
    if (!token) return;
    api.post('/users/verify-email', { token })
      .then((result) => setStatus({ loading: false, message: result.message, verified: true }))
      .catch((error) => setStatus({ loading: false, message: error.message || 'This verification link is invalid or expired.', verified: false }));
  }, [token]);

  return (
    <main className="login-page">
      <div className="login-form-wrap">
        <section className="login-form" aria-live="polite">
          <h1>{status.loading ? 'Verifying email' : status.verified ? 'Email verified' : 'Verification failed'}</h1>
          <p className={status.verified ? 'badge badge-green' : 'muted'}>{status.message}</p>
          {!status.loading && <Link className="btn btn-block" to="/login">Return to login</Link>}
        </section>
      </div>
    </main>
  );
}
