import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Badge } from '../../components/ui.jsx';
import { api, askChatbot } from '../../api/client.js';
import { useAuth } from '../../context/auth.js';
import { rm, when } from '../../hooks/useApi.js';

const price = p => Number(p.promo_price) > 0 ? Math.min(Number(p.promo_price), Number(p.selling_price)) : p.selling_price;
const SUGGESTIONS = ['How do I order?', 'How to sell second hand items?', 'How do I book installation?', 'Which sprocket set fits a Y15ZR?', 'Do you have brake pads?', 'Recommend engine oil', 'What are your opening hours?'];

export default function ChatbotPage() {
  const location = useLocation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [messages, setMessages] = useState([{ from: 'bot', text: 'Hi! I can help you find parts, place an order, book service or trade in a part. Ask in English or BM.' }]);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => {
    if (new URLSearchParams(location.search).has('product')) setOpen(false);
  }, [location.search]);

  const showHistory = async () => {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (!next || !user) return;
    setHistoryLoading(true);
    setHistoryError('');
    try { setHistory(await api.get('/chatbot/history')); }
    catch (error) { setHistoryError(error.message || 'Could not load chat history.'); }
    finally { setHistoryLoading(false); }
  };

  const send = async (text) => {
    const question = text.trim();
    if (!question || busy) return;
    setMessages((current) => [...current, { from: 'me', text: question }]);
    setInput('');
    setHistoryOpen(false);
    setBusy(true);
    try {
      const recentHistory = messages.slice(-10).map((message) => ({
        role: message.from === 'bot' ? 'assistant' : 'user',
        content: message.text,
      }));
      const response = await askChatbot({ message: question, history: recentHistory });
      setMessages((current) => [...current, { from: 'bot', text: response.reply, products: response.products ?? [], provider: response.provider, action: response.action }]);
    } catch (error) {
      setMessages((current) => [...current, { from: 'bot', text: error.message || 'I could not reach the parts assistant. Please try again.' }]);
    } finally { setBusy(false); }
  };

  return <>
    <button className={`chat-launcher ${open ? 'is-open' : ''}`} onClick={() => setOpen((value) => !value)} aria-label={open ? 'Close parts assistant' : 'Open parts assistant'} aria-expanded={open}>
      <span aria-hidden="true">{open ? '×' : '✦'}</span>{!open && <span>Ask X-One</span>}
    </button>
    {open && <section className="chat-widget" aria-label="X-One parts assistant">
      <header className="chat-widget-head"><div><strong>X-One Parts Assistant</strong><small>Parts, fitment and shop help</small></div><div className="chat-widget-actions">{user && <button type="button" onClick={showHistory}>{historyOpen ? 'Chat' : 'History'}</button>}<button type="button" aria-label="Close chat" onClick={() => setOpen(false)}>×</button></div></header>
      {historyOpen ? <div className="chat-history-panel">
        {historyLoading && <p className="muted">Loading your history…</p>}
        {historyError && <p className="booking-error">{historyError}</p>}
        {!historyLoading && !historyError && !history.length && <p className="muted">No saved chats yet. Your questions will appear here while signed in.</p>}
        {history.map((entry) => <article className="chat-history-entry" key={entry.id}><small>{when(entry.created_at)}</small><p><strong>You:</strong> {entry.question}</p><p><strong>Assistant:</strong> {entry.response_text || 'Previous response is unavailable.'}</p></article>)}
      </div> : <>
        <div className="chat-widget-messages">
          {messages.map((message, index) => <div key={index} className={`msg ${message.from}`}>{message.text}
            {message.products?.length > 0 && <div className="rec">{message.products.map((product) => <div key={product.id} className="rec-item"><div><strong>{product.name}</strong><small className="muted" style={{ display: 'block' }}>{rm(price(product))} · <Badge tone="green">{product.stock_qty} in stock</Badge></small></div><Link className="btn btn-sm" to={`/shop?${product.catalog_source === 'X-One second-hand' ? 'browse=used&' : ''}product=${product.id}`} onClick={() => setOpen(false)}>View part</Link></div>)}</div>}
            {message.action && <div><Link className="btn btn-sm" to={!user && !['/shop','/shop?browse=used','/shop/cart'].includes(message.action.path) ? '/login' : message.action.path} onClick={() => setOpen(false)}>{!user && !['/shop','/shop?browse=used','/shop/cart'].includes(message.action.path) ? 'Log in' : message.action.label} →</Link></div>}
            {message.provider && <small className="chat-source">Source: {message.provider}</small>}
          </div>)}
          {busy && <div className="msg bot muted">Checking the shop details and writing a reply…</div>}
          <div ref={end} />
        </div>
        <div className="chat-suggestions"><span>Try asking</span>{SUGGESTIONS.map((suggestion) => <button key={suggestion} type="button" onClick={() => send(suggestion)} disabled={busy}>{suggestion}</button>)}</div>
        <form className="chat-widget-form" onSubmit={(event) => { event.preventDefault(); send(input); }}><input aria-label="Ask the parts assistant" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask anything about parts or the shop…" /><button className="btn" disabled={busy || !input.trim()}>Send</button></form>
        <small className="chat-widget-note">Fitment is based on the shop catalogue. Confirm important compatibility with staff.</small>
      </>}
    </section>}
  </>;
}
