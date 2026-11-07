import { useState } from 'react';
import { Megaphone, Plus } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Textarea, fmtDateTime, useAction } from '../../components/ui.jsx';

export default function Notices() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi('/notices');
  const [form, setForm] = useState(null);
  const [run, busy] = useAction();
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const canPost = ['COE', 'ADMIN'].includes(user.role);
  const save = async () => { const ok = await run(() => api('/notices', { method: 'POST', body: form }), 'Notice published'); if (ok) { setForm(null); reload(); } };
  return (
    <>
      <PageHeader title="Notices" subtitle="Circulars for students and staff" actions={canPost && <Button icon={Plus} onClick={() => setForm({ title: '', body: '', audience: 'ALL' })}>New notice</Button>} />
      <div className="space-y-3">
        {data.length === 0 && <Card><Empty icon={Megaphone} title="No notices" /></Card>}
        {data.map((n) => (
          <Card key={n.id}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{n.title}</p><Badge tone="blue">{n.audience}</Badge></div>
            <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{n.body}</p>
            <p className="mt-2 text-xs text-slate-400">{fmtDateTime(n.created_at)}{n.author ? ` · ${n.author}` : ''}</p>
          </Card>
        ))}
      </div>
      <Modal open={!!form} onClose={() => setForm(null)} title="New notice" footer={<Button loading={busy} onClick={save}>Publish</Button>}>
        {form && (
          <div className="space-y-4">
            <Field label="Title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Audience"><Select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}><option value="ALL">Everyone</option><option value="STUDENT">Students</option><option value="STAFF">Staff</option></Select></Field>
            <Field label="Message"><Textarea rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
