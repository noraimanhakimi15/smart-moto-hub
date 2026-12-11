import { Field } from '../../components/ui.jsx';

export default function InvoiceRequest({ buyer, setBuyer, defaultName = '' }) {
  return <fieldset className="invoice-request">
    <legend>Payment documents</legend>
    <label><input type="checkbox" checked={buyer !== null} onChange={e =>
      setBuyer(e.target.checked ? { name: defaultName, tin: '' } : null)} /> Request a demo e-invoice</label>
    {buyer && <div className="form-grid">
      <Field label="Buyer name"><input required maxLength={120} value={buyer.name}
        onChange={e => setBuyer({ ...buyer, name: e.target.value })} /></Field>
      <Field label="Buyer TIN"><input required maxLength={30} value={buyer.tin}
        onChange={e => setBuyer({ ...buyer, tin: e.target.value })} /></Field>
    </div>}
    <small>A receipt is available after payment.</small>
  </fieldset>;
}
