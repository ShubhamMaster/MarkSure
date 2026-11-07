import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, fmtDate, num, useAction } from '../../components/ui.jsx';

export default function Sessions() {
  const { data, error, loading, reload } = useApi('/results/sessions');
  const programmes = useApi('/admin/programmes');
  const [form, setForm] = useState(null);
  const [run, busy] = useAction();
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const schemes = (programmes.data || []).flatMap((p) => (p.schemes || []).map((s) => ({ ...s, programme: p.name })));

  const create = async () => {
    const ok = await run(() => api('/results/sessions', { method: 'POST', body: { ...form, schemeId: Number(form.schemeId), semesterNo: Number(form.semesterNo) } }), (o) => `Session created, ${o.enrolled} enrolments`);
    if (ok) { setForm(null); reload(); }
  };

  return (
    <>
      <PageHeader title="Exam Sessions & Results" subtitle="Process → scrutinise → approve → publish"
        actions={<Button icon={Plus} onClick={() => setForm({ code: '', name: '', schemeId: schemes[0]?.id || '', semesterNo: 3, startDate: '', enrolStudents: true })}>New session</Button>} />
      <div className="grid gap-4 md:grid-cols-2">
        {data.length === 0 && <Card><Empty title="No sessions" /></Card>}
        {data.map((s) => (
          <Link key={s.id} to={`/staff/sessions/${s.id}`} className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-400 hover:shadow">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold">{s.name}</p><p className="mono text-xs text-slate-500">{s.code} · {s.scheme_code}</p></div>
              <Badge>{s.status}</Badge>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div><p className="label">Students</p><p className="font-semibold">{s.students}</p></div>
              <div><p className="label">Pass %</p><p className="font-semibold">{s.last_run ? `${num(s.last_run.pass_pct, 1)}%` : '—'}</p></div>
              <div><p className="label">Open flags</p><p className="font-semibold">{s.open_flags}</p></div>
            </div>
            <p className="mt-3 text-xs text-slate-500">Starts {fmtDate(s.start_date)}{s.published_at ? ` · published ${fmtDate(s.published_at)}` : ''}</p>
          </Link>
        ))}
      </div>
      <Modal open={!!form} onClose={() => setForm(null)} title="New exam session" footer={<Button loading={busy} onClick={create}>Create</Button>}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Code" hint="e.g. NOV2026"><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
            <Field label="Semester"><Input type="number" min={1} max={12} value={form.semesterNo} onChange={(e) => setForm({ ...form, semesterNo: e.target.value })} /></Field>
            <Field label="Name" className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nov–Dec 2026 · Semester III" /></Field>
            <Field label="Scheme" className="sm:col-span-2"><Select value={form.schemeId} onChange={(e) => setForm({ ...form, schemeId: e.target.value })}>{schemes.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.programme}</option>)}</Select></Field>
            <Field label="Start date"><Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={form.enrolStudents} onChange={(e) => setForm({ ...form, enrolStudents: e.target.checked })} />Auto-enrol students & create coded scripts</label>
          </div>
        )}
      </Modal>
    </>
  );
}
