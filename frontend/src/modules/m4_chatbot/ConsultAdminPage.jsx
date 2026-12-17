import { useState } from 'react';
import { PageHeader, Table, Badge, StatCard, Card, Modal, Field, BarList } from '../../components/ui.jsx';
import { ask, toast } from '../../components/dialog.js';
import { useApi, when } from '../../hooks/useApi.js';
import { api } from '../../api/client.js';

// MODULE 4 — Admin side: FAQ CRUD, chat logs, "Chatbot Usage & FAQ report".
// Compatibility data is owned by Module 2 (Products page) — this module only READS it.
export default function ConsultAdminPage() {
  const [faqs, setFaqs] = useApi('/faqs');
  const [logs, setLogs] = useApi('/chat-logs');
  const [models] = useApi('/motorcycle-models');
  const [products] = useApi('/products');
  const [tab, setTab] = useState('logs');
  const [editing, setEditing] = useState(null);

  const mName = (id) => { const m = models.find((x) => x.id === id); return m ? `${m.brand} ${m.model}` : '-'; };
  const byModel = models.map((m) => ({ label: m.model, value: logs.filter((l) => l.motorcycle_model_id === m.id).length })).filter((x) => x.value);
  const answered = logs.filter((l) => l.recommended_product_ids.length).length;

  const saveFaq = async () => {
    const saved = editing.id
      ? await api.put(`/faqs/${editing.id}`, editing)
      : await api.post('/faqs', editing);
    setFaqs(editing.id ? faqs.map((faq) => (faq.id === saved.id ? saved : faq)) : [...faqs, saved]);
    setEditing(null);
    toast('FAQ saved');
  };
  const deleteFaq = async (faq) => {
    if (!await ask({ title: 'Delete this FAQ?', message: faq.question, confirm: 'Delete FAQ', danger: true })) return;
    await api.del(`/faqs/${faq.id}`);
    setFaqs(faqs.filter((row) => row.id !== faq.id));
  };
  const toggleFlag = async (log) => {
    const saved = await api.put(`/chat-logs/${log.id}`, { flagged_wrong: !log.flagged_wrong });
    setLogs(logs.map((row) => (row.id === saved.id ? saved : row)));
  };

  return (
    <>
      <PageHeader module="Module 4" title="Parts Consultation" subtitle="Manage FAQs and review database-based recommendations" />
      <div className="grid grid-4 mb">
        <StatCard label="Conversations" value={logs.length} tone="blue" />
        <StatCard label="Answered with parts" value={`${logs.length ? Math.round((answered / logs.length) * 100) : 0}%`} tone="green" />
        <StatCard label="Flagged wrong" value={logs.filter((l) => l.flagged_wrong).length} hint="review & refine prompt" tone="red" />
        <StatCard label="Active FAQs" value={faqs.filter((f) => f.is_active).length} tone="accent" />
      </div>

      <div className="tabs">
        <button aria-pressed={tab === 'logs'} onClick={() => setTab('logs')}>Chat logs</button>
        <button aria-pressed={tab === 'faqs'} onClick={() => setTab('faqs')}>FAQs</button>
        <button aria-pressed={tab === 'report'} onClick={() => setTab('report')}>Usage report</button>
      </div>

      {tab === 'logs' && (
        <Table
          columns={[
            { key: 'created_at', label: 'Time', render: (r) => <span className="nowrap">{when(r.created_at)}</span> },
            { key: 'm', label: 'Bike', render: (r) => mName(r.motorcycle_model_id) },
            { key: 'question', label: 'Customer asked' },
            { key: 'rec', label: 'Bot recommended', render: (r) => r.recommended_product_ids.length ? r.recommended_product_ids.map((id) => products.find((p) => p.id === id)?.name).join(', ') : <span className="muted">No match</span> },
            { key: 'f', label: 'Review', render: (r) => r.flagged_wrong ? <Badge tone="red">Flagged</Badge> : <Badge tone="green">OK</Badge> },
            { key: 'a', label: '', align: 'right', render: (r) => <button className="link-btn" onClick={() => toggleFlag(r)}>{r.flagged_wrong ? 'Unflag' : 'Flag wrong'}</button> },
          ]}
          rows={[...logs].reverse()}
        />
      )}

      {tab === 'faqs' && (
        <>
          <div className="toolbar"><button className="btn" onClick={() => setEditing({ question: '', answer: '', is_active: 1 })}>Add FAQ</button></div>
          <Table
            columns={[
              { key: 'question', label: 'Question', render: (r) => <strong>{r.question}</strong> },
              { key: 'answer', label: 'Answer' },
              { key: 'is_active', label: 'Status', render: (r) => <Badge tone={r.is_active ? 'green' : 'grey'}>{r.is_active ? 'Active' : 'Hidden'}</Badge> },
              { key: 'a', label: '', align: 'right', render: (r) => <div className="row-actions"><button className="link-btn" onClick={() => setEditing({ ...r })}>Edit</button><button className="link-btn danger" onClick={() => deleteFaq(r)}>Delete</button></div> },
            ]}
            rows={faqs}
          />
        </>
      )}

      {tab === 'report' && (
        <div className="grid grid-2">
          <Card title="Questions by motorcycle model"><BarList data={byModel} tone="blue" /></Card>
          <Card title="Most recommended parts">
            <BarList tone="accent" data={products.map((p) => ({ label: p.sku, value: logs.filter((l) => l.recommended_product_ids.includes(p.id)).length })).filter((x) => x.value)} />
          </Card>
        </div>
      )}

      <Modal open={!!editing} title={editing?.id ? 'Edit FAQ' : 'Add FAQ'} onClose={() => setEditing(null)} onSubmit={saveFaq}
        footer={<><button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button><button className="btn">Save</button></>}>
        {editing && (
          <div style={{ display: 'grid', gap: 12 }}>
            <Field label="Question"><input required maxLength={255} value={editing.question} onChange={(e) => setEditing({ ...editing, question: e.target.value })} /></Field>
            <Field label="Answer"><textarea required rows={3} value={editing.answer} onChange={(e) => setEditing({ ...editing, answer: e.target.value })} /></Field>
            <Field label="Status"><select value={Number(editing.is_active)} onChange={(e) => setEditing({ ...editing, is_active: Number(e.target.value) })}><option value={1}>Active</option><option value={0}>Hidden</option></select></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
