import { useState, useRef, useEffect } from 'react';
import { Card, Field, Badge } from '../../components/ui.jsx';
import { useApi, rm } from '../../hooks/useApi.js';
import { askChatbot } from '../../api/client.js';
import { useCart } from '../../context/cart.js';

// MODULE 4 — AI Technical Consultation (Rizat), customer side.
// Flask: POST /api/chatbot/ask -> query compatible in-stock products from MySQL -> send ONLY those to Gemini
// -> Gemini writes the reply. Bot can never recommend a part that isn't in the DB.
export default function ChatbotPage() {
  const [models] = useApi('/motorcycle-models');
  const { add } = useCart();
  const [model, setModel] = useState('');
  const [budget, setBudget] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState([{ from: 'bot', text: 'Hi! I\'m the X-One virtual mechanic. Pick your motorcycle on the left, then tell me what you need.' }]);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const send = async (text) => {
    if (busy || !text.trim()) return;
    setMsgs((m) => [...m, { from: 'me', text }]);
    setInput('');
    setBusy(true);
    try {
      const history = msgs.slice(1).map((m) => ({
        role: m.from === 'bot' ? 'assistant' : 'user',
        text: m.text,
      }));
      const res = await askChatbot({
        motorcycle_model_id: model || null,
        budget: budget === '' ? null : Number(budget),
        message: text,
        history,
      });
      setMsgs((m) => [...m, { from: 'bot', text: res.reply, products: res.products }]);
    } catch (error) {
      console.error('Ask the mechanic failed:', error);
      setMsgs((m) => [...m, {
        from: 'bot',
        text: 'I could not reach the mechanic service just now. Please try again in a moment.',
      }]);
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
                <button key={s} className="pay-opt" style={{ textAlign: 'left' }} disabled={busy} onClick={() => send(s)}>{s}</button>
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
        <div className="ai-note">AI replies (Google Gemini) are limited to parts in X-One's database. Staff can confirm before you buy.</div>
      </div>
    </div>
  );
}
