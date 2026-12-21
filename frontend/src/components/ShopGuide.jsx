import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';


const tours = {
  Staff: [
    ['Shop floor', 'Start with the tasks at the top of Dashboard. Check upcoming appointments before packing orders.', '/admin'],
    ['Point of sale', 'Search for the part, check quantity and confirm the payment before issuing a receipt.', '/admin/pos'],
    ['Orders', 'Pack paid orders. Mark pickups ready and confirm collection only when the rider arrives. Add tracking for courier orders.', '/admin/orders'],
    ['Service bookings', 'Check the timetable and set a duration before accepting a request.', '/admin/bookings'],
    ['Inspection desk', 'Use the booked inspection to award points. For a walk-in, check condition and attach a photo before listing.', '/admin/trade-ins']
  ],
  Manager: [
    ['Products', 'Search by name or SKU. Select Low stock only to find parts to replenish.', '/admin/products'],
    ['Restock Orders', 'Review quantities grouped by supplier before placing a restock order.', '/admin/batching'],
    ['Counter Sales', 'Choose a cashier to review their counter transactions.', '/admin/pos'],
    ['Trade-in review', 'Filter inspections by date and outcome to review decisions and asking prices.', '/admin/trade-ins'],
    ['Sales Report', 'Compare performance by month, channel or staff member. Use Custom range for specific dates.', '/admin/sales-report']
  ],
  Boss: [
    ['Dashboard', 'Compare this month with last month. Use last month’s sales as a starting point for your target.', '/admin'],
    ['Customer reports', 'Open unresolved issues, reply and update the status. Customers receive inbox and email updates.', '/admin/reports'],
    ['Sales Report', 'Select a month and filter by channel or staff to investigate results.', '/admin/sales-report'],
    ['Green Analytics', 'Review estimates for workshop sustainability and sales forecasts.', '/admin/green']
  ],
};
export default function ShopGuide({ home, user, role }) {
  const seen = 'xone.guide.v2.' + (role || 'rider') + '.' + (user?.id ?? 'guest');
  const dialog = useRef(null);
  const [welcome, setWelcome] = useState(() => {
    try { return !localStorage.getItem(seen); } catch { return true; }
  });
  const [topics, setSteps] = useState(() => role ? tours[role].map(([title,text,path]) => ({title,text,path,label:title})) : []);
  const [more, setMore] = useState(false);
  const steps = more || role ? topics : topics.slice(0,5);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState(false);
  function finish() {
    setOpen(false);
    setWelcome(false);
    try { localStorage.setItem(seen, 'yes'); } catch { /* private browser */ }
  }
  const auto = Boolean(user && home && welcome);
  const [open, setOpen] = useState(auto);
  function start() { setMore(false); setIndex(0); setOpen(true); }
  useEffect(() => {
    if (!open) return;
    const current = dialog.current;
    current.showModal();
    let active = true;
    if (!role) api.get('/chatbot/guide').then(data => {
      if (!data?.length) throw new Error();
      if (active) { setSteps(data); setError(false); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; current.close(); };
  }, [open, role]);
  const step = steps[index];
  const login = step && !user && !['/shop','/shop/cart','/shop?browse=used'].includes(step.path);
  const offer = welcome && home && !user && !open;
  return <div className="guide-bar">
    {offer && <strong>New to X-One?</strong>}
    <button onClick={start}>{offer ? 'Start tutorial' : 'How to use'}</button>
    {offer && <button onClick={finish}>Skip tutorial</button>}
    <dialog ref={dialog} className="shop-guide" aria-labelledby="guide-title" onCancel={finish}>
      <div className="guide-controls"><strong id="guide-title">{role ? role + ' guide' : 'X-One rider guide'}</strong><button onClick={finish}>Skip tutorial</button></div>
      {error ? <p role="alert">Guide unavailable. Close and retry, or ask X-One.</p> : !step ? <p>Loading guide…</p> : <>
        <progress value={index+1} max={steps.length} />
        <select aria-label="Jump to topic" value={index} onChange={e => setIndex(Number(e.target.value))}>
          {steps.map((s,i) => <option key={s.title} value={i}>{i+1}. {s.title}</option>)}
        </select>
        {!role && <button className="guide-more" onClick={() => { setMore(!more); setIndex(0); }}>{more ? 'Back to 5 essentials' : 'All help topics (' + topics.length + ')'}</button>}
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
