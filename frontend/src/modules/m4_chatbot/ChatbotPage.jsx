import { useState, useRef, useEffect } from 'react';
import { Card, Field, Badge } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';
import { askChatbot } from '../../api/client.js';
import { useCart } from '../../context/cart.js';

// MODULE 4 — customer parts consultation using database compatibility and FAQ rules.
export default function ChatbotPage() {
  const [models] = useApi('/motorcycle-models');
  const { add } = useCart();
  const [model, setModel] = useState('');
  const [budget, setBudget] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState([{ from: 'bot', text: 'Hi! I\'m the X-One parts assistant. Pick your motorcycle on the left, then tell me what you need.' }]);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const send = async (text) => {
    if (!text.trim()) return;
    setMsgs((m) => [...m, { from: 'me', text }]);
    setInput('');
    setBusy(true);
    try {
      const res = await askChatbot({ motorcycle_model_id: model || null, budget, message: text });
      setMsgs((m) => [...m, { from: 'bot', text: res.reply, products: res.products, provider: res.provider }]);
    } catch (error) {
      setMsgs((m) => [...m, { from: 'bot', text: error.message || 'The consultation service is unavailable. Please try again.' }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat">
      <Card title="Your bike">
        <div style={{ display: 'grid', gap: 12 }}>
          <Field label="Motorcycle model">
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">Select…</option>
              {models.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.model}</option>)}
            </select>
          </Field>
          <Field label="Budget (RM, optional)"><input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 150" /></Field>
          <div>
            <span className="muted" style={{ fontSize: 12 }}>Try asking</span>
            <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
              {['Sprocket set yang sesuai?', 'Need new brake pads', 'Recommend engine oil', 'Opening hours?'].map((s) => (
                <button key={s} className="pay-opt" style={{ textAlign: 'left' }} onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="chat-window">
        <div className="chat-msgs">
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.from}`}>
              {m.text}
              {m.provider && <small className="muted" style={{ display: 'block', marginTop: 6 }}>Source: {m.provider}</small>}
              {m.products?.length > 0 && (
                <div className="rec">
                  {m.products.map((p) => (
                    <div key={p.id} className="rec-item">
                      <div><strong style={{ fontSize: 13 }}>{p.name}</strong><div className="muted" style={{ fontSize: 12 }}>{rm(p.selling_price)} · <Badge tone="green">{p.stock_qty} in stock</Badge></div></div>
                      <button className="btn btn-sm" onClick={() => add(p)}>Add</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {busy && <div className="msg bot muted">Checking compatible parts…</div>}
          <div ref={end} />
        </div>
        <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask in English or BM…" />
          <button className="btn" disabled={busy}>Send</button>
        </form>
        <div className="ai-note">Recommendations use X-One's verified compatibility and stock records. Ask staff to confirm fitment before purchase.</div>
      </div>
    </div>
  );
}
