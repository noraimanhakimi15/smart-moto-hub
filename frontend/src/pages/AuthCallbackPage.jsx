import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, ROLE } from '../context/auth.js';

function readCallback() {
  const query = window.location.hash.split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  try {
    const token = params.get('access_token');
    const user = JSON.parse(params.get('user') ?? 'null');
    return token && user?.id && user?.role_id ? { token, user } : null;
  } catch {
    return null;
  }
}

export default function AuthCallbackPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [callback] = useState(readCallback);

  useEffect(() => {
    if (!callback) return;
    login(callback.user, callback.token);
    navigate(callback.user.role_id === ROLE.CUSTOMER ? '/shop' : '/admin', { replace: true });
  }, [callback, login, navigate]);

  return (
    <main className="login-page">
      <div className="login-form-wrap">
        <p role="status">{callback ? 'Completing sign-in…' : 'Social sign-in failed. Return to login and try again.'}</p>
      </div>
    </main>
  );
}
