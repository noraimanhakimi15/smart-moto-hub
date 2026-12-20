import Logo from '../../components/Logo.jsx';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useApi, rm, when } from '../../hooks/useApi.js';

export default function ReceiptPage() {
  const { id } = useParams();
  const customer = useLocation().pathname.startsWith('/shop/');
  const [receipt, , loading] = useApi(`/receipts/${id}`);
  if (loading) return <p>Loading receipt…</p>;
  if (!receipt.receipt_no) return <p>Receipt unavailable.</p>;
  const subtotal = receipt.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const discount = (receipt.redeemed_points ?? 0) / 100;
  const delivery = receipt.total + discount - subtotal;
  return <>
    <div className="toolbar"><Link className="btn btn-ghost" to={customer ? '/shop/orders' : '/admin/receipts'}>← {customer ? 'My orders' : 'Receipts'}</Link>
      <button className="btn" onClick={() => window.print()}>Print receipt</button></div>
    <article className="invoice"><header className="invoice-head"><Logo>Melaka</Logo><strong>Receipt {receipt.receipt_no}</strong></header>
      <p>Order #{receipt.order_id} · {when(receipt.order_date)} · {receipt.payment_method === 'FPX_SANDBOX' ? 'FPX simulation' : receipt.payment_method}</p>
      <table><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Amount</th></tr></thead>
      <tbody>{receipt.items.map((item, i) => <tr key={i}><td>{item.name}<small className="muted"> {Object.values(item.options ?? {}).join(' · ')}</small></td>
        <td className="num">{item.quantity}</td><td className="num">{rm(item.unit_price)}</td><td className="num">{rm(item.quantity * item.unit_price)}</td></tr>)}</tbody></table>
      {discount > 0 && <p>Points redeemed ({receipt.redeemed_points} pts) · −{rm(discount)}</p>}
      {delivery > 0.005 && <p>Delivery {rm(delivery)}</p>}
      <h2 className="receipt-total"><span>Total paid</span> {rm(receipt.total)}</h2></article>
  </>;
}
