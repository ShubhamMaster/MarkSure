import { useState } from 'react';
import { LifeBuoy, Plus } from 'lucide-react';
import { api, useApi } from '../api.js';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Textarea, fmtDateTime, label, useAction } from '../components/ui.jsx';

const CATS = ['MARKS_MISSING', 'WRONG_DETAILS', 'RESULT_ERROR', 'PAYMENT', 'REVALUATION_DELAY', 'OTHER'];

export default function Grievances({ staff = false }) {
  const { data, error, loading, reload } = useApi('/grievances');
  const [form, setForm] = useState(null);
  const [reply, setReply] = useState(null);
  const [run, busy] = useAction();
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  const create = async () => {
    const ok = await run(() => api('/grievances', { method: 'POST', body: form }), 'Grievance submitted');
    if (ok) { setForm(null); reload(); }
  };
  const respond = async () => {
    const ok = await run(() => api(`/grievances/${reply.id}`, { method: 'PATCH', body: { status: reply.status, response: reply.response } }), 'Response sent');
    if (ok) { setReply(null); reload(); }
  };

  return (
    <>
      <PageHeader title="Grievances" subtitle={staff ? 'Student complaints routed to the examination section' : 'Raise an issue with the examination section'}
        actions={!staff && <Button icon={Plus} onClick={() => setForm({ category: 'MARKS_MISSING', subject: '', description: '' })}>New grievance</Button>} />
      <Card bodyClass="p-0 sm:p-0">
        {data.length === 0 ? <Empty icon={LifeBuoy} title="No grievances" /> : (
          <ul className="divide-y divide-slate-100">
            {data.map((g) => (
              <li key={g.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold"><span className="mono">{g.ticket_no}</span> · {g.subject}</p>
                    <p className="text-xs text-slate-500">{label(g.category)} · {fmtDateTime(g.created_at)}{staff && ` · ${g.prn} ${g.full_name}`}</p>
                  </div>
                  <div className="flex items-center gap-2"><Badge>{g.status}</Badge>{staff && g.status !== 'CLOSED' && <Button size="sm" variant="secondary" onClick={() => setReply({ id: g.id, status: 'RESOLVED', response: g.response || '' })}>Respond</Button>}</div>
                </div>
                <p className="mt-2 text-sm text-slate-700">{g.description}</p>
                {g.response && <p className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><b>Response{g.responder ? ` (${g.responder})` : ''}:</b> {g.response}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Modal open={!!form} onClose={() => setForm(null)} title="New grievance" footer={<Button loading={busy} onClick={create}>Submit</Button>}>
        {form && (
          <div className="space-y-4">
            <Field label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</Select></Field>
            <Field label="Subject"><Input value={form.subject} maxLength={150} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
            <Field label="Description" hint="Minimum 10 characters"><Textarea value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
      <Modal open={!!reply} onClose={() => setReply(null)} title="Respond to grievance" footer={<Button loading={busy} onClick={respond}>Send</Button>}>
        {reply && (
          <div className="space-y-4">
            <Field label="Status"><Select value={reply.status} onChange={(e) => setReply({ ...reply, status: e.target.value })}>{['IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select></Field>
            <Field label="Response"><Textarea value={reply.response} onChange={(e) => setReply({ ...reply, response: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
