import { useEffect, useState } from 'react';
import { Field, Modal } from './ui.jsx';

// Mounted once in AdminLayout. Listens for ask() and toast() from dialog.js.
export default function DialogHost() {
  const [request, setRequest] = useState(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const onAsk = (event) => { setText(''); setRequest(event.detail); };
    const onToast = (event) => setNote(event.detail);
    window.addEventListener('smh-ask', onAsk);
    window.addEventListener('smh-toast', onToast);
    return () => { window.removeEventListener('smh-ask', onAsk); window.removeEventListener('smh-toast', onToast); };
  }, []);
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(''), 3500);
    return () => window.clearTimeout(timer);
  }, [note]);

  const finish = (value) => { request.resolve(value); setRequest(null); };
  const input = request?.input;
  return <>
    <Modal open={!!request} title={request?.title} onClose={() => finish(input ? null : false)} onSubmit={() => finish(input ? text.trim() : true)}
      footer={<><button type="button" className="btn btn-ghost" onClick={() => finish(input ? null : false)}>Cancel</button>
        <button className={`btn ${request?.danger ? 'btn-danger' : ''}`} autoFocus={!input}>{request?.confirm ?? 'Confirm'}</button></>}>
      {request?.message && <p className="dialog-message">{request.message}</p>}
      {input && <Field label={input.label}><textarea rows={3} autoFocus required={input.required} maxLength={450} value={text} onChange={(e) => setText(e.target.value)} /></Field>}
    </Modal>
    <div className="toast-slot" role="status">{note && <div className="toast">{note}</div>}</div>
  </>;
}
