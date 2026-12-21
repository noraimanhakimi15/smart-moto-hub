import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';


export default function ShopGuide({ home, user }) {
  const seen = 'xone.guide.v1.' + (user?.id ?? 'guest');
  const dialog = useRef(null);
  const [welcome, setWelcome] = useState(() => {
    try { return !localStorage.getItem(seen); } catch { return true; }
  });
  const [steps, setSteps] = useState([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(false);
  function finish() {
    setOpen(false);
    setWelcome(false);
    try { localStorage.setItem(seen, 'yes'); } catch { /* private browser */ }
  }
  const auto = Boolean(user && home && welcome);
  const [open, setOpen] = useState(auto);
  function start() { setIndex(0); setOpen(true); }
  useEffect(() => {
    if (!open) return;
    const current = dialog.current;
    current.showModal();
    let active = true;
    api.get('/chatbot/guide').then(data => {
      if (!data?.length) throw new Error();
      if (active) { setSteps(data); setError(false); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; current.close(); };
  }, [open]);
  const step = steps[index];
  const login = step && !user && !['/shop','/shop/cart','/shop?browse=used'].includes(step.path);
  const offer = welcome && home && !user;
  return <div className="guide-bar">
    {offer && <strong>New to X-One?</strong>}
    <button onClick={start}>{offer ? 'Start tutorial' : 'How to use'}</button>
    {offer && <button onClick={finish}>Skip tutorial</button>}
    <dialog ref={dialog} className="shop-guide" aria-labelledby="guide-title" onCancel={finish}>
      <div className="guide-controls"><strong id="guide-title">X-One rider guide</strong><button onClick={finish}>Skip tutorial</button></div>
      {error ? <p role="alert">Guide unavailable. Close and retry, or ask X-One.</p> : !step ? <p>Loading guide…</p> : <>
        <progress value={index+1} max={steps.length} />
        <select aria-label="Jump to topic" value={index} onChange={e => setIndex(Number(e.target.value))}>
          {steps.map((s,i) => <option key={s.title} value={i}>{i+1}. {s.title}</option>)}
        </select>
        <div aria-live="polite"><h2>{step.title}</h2><p>{step.text}</p></div>
        <Link to={login ? '/login' : step.path} onClick={finish}>{login ? 'Log in to continue' : step.label} →</Link>
        <div className="guide-controls"><button disabled={!index} onClick={() => setIndex(index-1)}>Back</button>
          <span>{index+1} / {steps.length}</span>
          {index+1 === steps.length ? <button className="btn" onClick={finish}>Finish</button> : <button className="btn" onClick={() => setIndex(index+1)}>Next</button>}
        </div>
      </>}
    </dialog>
  </div>;
}
