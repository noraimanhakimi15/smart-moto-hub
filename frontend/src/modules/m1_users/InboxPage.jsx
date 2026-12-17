import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/ui.jsx';
import { api } from '../../api/client.js';
import { when } from '../../hooks/useApi.js';

export default function InboxPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const unreadCount = notifications.filter((item) => !item.read_at).length;

  useEffect(() => {
    let active = true;
    api.get('/notifications')
      .then((rows) => { if (active) setNotifications(rows); })
      .catch((reason) => { if (active) setError(reason.message || 'Could not load your inbox.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const openItem = async (item) => {
    if (!item.read_at) {
      try {
        const updated = await api.post(`/notifications/${item.id}/read`);
        setNotifications((current) => current.map((row) => row.id === item.id ? updated : row));
        window.dispatchEvent(new Event('smh-inbox-read'));
      } catch (reason) { setError(reason.message || 'Could not update this notification.'); return; }
    }
    if (item.link) navigate(item.link);
  };
  const markAll = async () => {
    try { await api.post('/notifications/read-all'); setNotifications((current) => current.map((row) => ({ ...row, read_at: row.read_at || new Date().toISOString() }))); window.dispatchEvent(new Event('smh-inbox-read')); }
    catch (reason) { setError(reason.message || 'Could not mark notifications as read.'); }
  };

  return <>
    <PageHeader module="Your account" title="Inbox" subtitle={`${unreadCount} unread update${unreadCount === 1 ? '' : 's'} · Recent activity for your role`} actions={<button type="button" className="btn btn-ghost" disabled={!unreadCount} onClick={markAll}>Mark all as read</button>} />
    {error && <p className="inbox-error" role="alert">{error}</p>}
    {loading ? <p className="muted">Loading your inbox…</p> : !notifications.length ? <section className="inbox-empty"><span aria-hidden="true">✦</span><h2>You’re all caught up</h2><p>Important shop updates will appear here.</p></section> : <div className="inbox-list">
      {notifications.map((item) => <button type="button" key={item.id} className={`inbox-item ${item.read_at ? 'is-read' : 'is-unread'}`} onClick={() => openItem(item)}>
        <span className={`inbox-category category-${item.category}`}>{item.category}</span>
        <span className="inbox-item-copy"><strong>{item.title}</strong><span>{item.message}</span><small>{when(item.created_at)}</small></span>
        {!item.read_at && <span className="inbox-unread-dot" aria-label="Unread" />}
        {item.link && <span className="inbox-arrow" aria-hidden="true">›</span>}
      </button>)}
    </div>}
  </>;
}
