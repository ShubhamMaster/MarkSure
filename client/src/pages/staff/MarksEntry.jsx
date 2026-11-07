import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ClipboardPaste, Lock, RotateCcw, Save, Send, Unlock } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Alert, Badge, Button, Card, ErrorBox, Field, Loading, Modal, PageHeader, Textarea, cx, num, useAction } from '../../components/ui.jsx';

export default function MarksEntry() {
  const [params] = useSearchParams();
  const key = { sessionId: Number(params.get('sessionId')), courseId: Number(params.get('courseId')), componentId: Number(params.get('componentId')) };
  const { user } = useAuth();
  const nav = useNavigate();
  const { data, error, loading, reload } = useApi(`/marks/sheet?${params.toString()}`);
  const [rows, setRows] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [paste, setPaste] = useState(null);
  const [reasonModal, setReasonModal] = useState(null);
  const [run, busy] = useAction();

  useEffect(() => {
    if (data) { setRows(data.rows.map((r) => ({ ...r, value: r.is_absent ? 'AB' : r.marks === null ? '' : String(Number(r.marks)) }))); setDirty(false); }
  }, [data]);

  const max = data ? Number(data.max_marks) : 0;
  const invalid = (v) => v !== '' && v.toUpperCase() !== 'AB' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > max || Number(v) * 2 !== Math.round(Number(v) * 2));
  const stats = useMemo(() => {
    const vals = rows.filter((r) => r.value !== '' && r.value.toUpperCase() !== 'AB' && !invalid(r.value)).map((r) => Number(r.value));
    return { entered: rows.filter((r) => r.value !== '').length, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, errors: rows.filter((r) => invalid(r.value)).length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, max]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  const setVal = (i, v) => { setRows((rs) => rs.map((r, j) => (j === i ? { ...r, value: v } : r))); setDirty(true); };
  const save = async () => {
    const entries = rows.filter((r) => r.value !== '' || r.marks !== null || r.is_absent).map((r) => {
      const ab = r.value.toUpperCase() === 'AB';
      return { enrolmentId: r.enrolment_id, isAbsent: ab, marks: ab || r.value === '' ? null : Number(r.value) };
    });
    const ok = await run(() => api('/marks/sheet', { method: 'PUT', body: { ...key, entries } }), (o) => `Saved ${o.saved} change(s)`);
    if (ok) reload();
    return ok;
  };
  const act = async (path, msg, remarks) => {
    if (dirty && path === 'submit') { const saved = await save(); if (!saved) return; }
    const ok = await run(() => api(`/marks/sheet/${path}`, { method: 'POST', body: { ...key, remarks } }), msg);
    if (ok) { setReasonModal(null); if (path === 'approve' || path === 'submit') nav('/staff/marks'); else reload(); }
  };
  const applyPaste = () => {
    // Accepts "PRN,marks" or "PRN<TAB>marks" lines (copied from Excel) or a single column in PRN order
    const lines = paste.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const byPrn = new Map();
    let col = [];
    for (const l of lines) {
      const parts = l.split(/[,\t;]+/).map((x) => x.trim());
      if (parts.length >= 2) byPrn.set(parts[0].toUpperCase(), parts[1]); else col.push(parts[0]);
    }
    setRows((rs) => rs.map((r, i) => {
      if (byPrn.has(r.prn.toUpperCase())) return { ...r, value: byPrn.get(r.prn.toUpperCase()) };
      if (col.length && i < col.length) return { ...r, value: col[i] };
      return r;
    }));
    col = [];
    setDirty(true);
    setPaste(null);
  };
  const onKey = (e, i) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); document.getElementById(`m-${i + 1}`)?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); document.getElementById(`m-${i - 1}`)?.focus(); }
  };

  const canApprove = ['HOD', 'COE'].includes(user.role) && data.state === 'SUBMITTED';
  return (
    <>
      <Link to="/staff/marks" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />All sheets</Link>
      <PageHeader title={`${data.code} · ${data.component_name}`} subtitle={`${data.title} · ${data.session_name} · maximum ${max} marks`}
        actions={<>
          <Badge>{data.state}</Badge>
          {data.editable && <Button variant="secondary" icon={ClipboardPaste} onClick={() => setPaste('')}>Paste from Excel</Button>}
          {data.editable && <Button variant="secondary" icon={Save} loading={busy} disabled={!dirty || stats.errors > 0} onClick={save}>Save draft</Button>}
          {data.editable && <Button icon={Send} loading={busy} disabled={stats.errors > 0} onClick={() => act('submit', 'Submitted for HoD approval')}>Submit</Button>}
          {canApprove && <Button variant="secondary" icon={RotateCcw} onClick={() => setReasonModal({ path: 'reject', title: 'Return to faculty' })}>Return</Button>}
          {canApprove && <Button variant="success" icon={CheckCircle2} loading={busy} onClick={() => act('approve', 'Approved and locked')}>Approve & lock</Button>}
          {user.role === 'COE' && data.state === 'LOCKED' && <Button variant="secondary" icon={Unlock} onClick={() => setReasonModal({ path: 'unlock', title: 'Unlock marks sheet' })}>Unlock</Button>}
        </>}
      />
      {data.state === 'LOCKED' && <Alert tone="green" className="mb-4" title="Locked"><Lock className="mr-1 inline h-3 w-3" />Approved marks are locked. Only the CoE can unlock them, with a reason recorded in the audit ledger.</Alert>}
      {data.remarks && data.state === 'DRAFT' && <Alert tone="amber" className="mb-4" title="Returned with remarks">{data.remarks}</Alert>}
      {data.editable && <Alert className="mb-4">Type marks or <b>AB</b> for absent. Press <b>Enter</b> to move down. Every save is recorded in the tamper-evident audit ledger.</Alert>}

      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl border bg-white p-3"><p className="label">Entered</p><p className="text-lg font-bold">{stats.entered}/{rows.length}</p></div>
        <div className="rounded-xl border bg-white p-3"><p className="label">Average</p><p className="text-lg font-bold">{num(stats.avg, 1)}</p></div>
        <div className={cx('rounded-xl border bg-white p-3', stats.errors && 'border-rose-300 bg-rose-50')}><p className="label">Invalid</p><p className="text-lg font-bold">{stats.errors}</p></div>
      </div>

      <Card bodyClass="p-0 sm:p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th className="hidden sm:table-cell">#</th><th className="hidden sm:table-cell">PRN</th><th>Student</th><th className="hidden md:table-cell">Attendance</th><th className="text-right sm:text-left">Marks / {max}</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.enrolment_id}>
                  <td className="hidden text-slate-400 sm:table-cell">{i + 1}</td>
                  <td className="mono hidden text-xs sm:table-cell">{r.prn}</td>
                  <td className="min-w-0">
                    <span className="block break-words">{r.full_name}</span>
                    <span className="mono block text-xs text-slate-500 sm:hidden">{i + 1}. {r.prn}{r.attendance_pct !== null && ` · ${num(r.attendance_pct, 0)}%`}</span>
                  </td>
                  <td className="hidden md:table-cell">{r.attendance_pct === null ? '—' : `${num(r.attendance_pct, 0)}%`}</td>
                  <td className="text-right sm:text-left">
                    <input
                      id={`m-${i}`} value={r.value} disabled={!data.editable} inputMode="decimal" onKeyDown={(e) => onKey(e, i)} onChange={(e) => setVal(i, e.target.value)}
                      className={cx('input w-20 text-center sm:w-24', invalid(r.value) && 'border-rose-500 bg-rose-50', r.value.toUpperCase() === 'AB' && 'font-semibold text-rose-600')}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={paste !== null} onClose={() => setPaste(null)} title="Paste marks from Excel" footer={<Button onClick={applyPaste}>Apply</Button>}>
        <p className="mb-2 text-sm text-slate-600">Paste two columns (<b>PRN</b> and <b>marks</b>) copied from Excel, or a single column of marks in the same PRN order as this sheet.</p>
        <Textarea rows={10} className="mono" value={paste || ''} onChange={(e) => setPaste(e.target.value)} placeholder={'2025CSE001\t32\n2025CSE002\tAB'} />
      </Modal>
      <Modal open={!!reasonModal} onClose={() => setReasonModal(null)} title={reasonModal?.title}
        footer={<Button loading={busy} onClick={() => act(reasonModal.path, reasonModal.path === 'unlock' ? 'Sheet unlocked' : 'Returned to faculty', reasonModal.reason)}>Confirm</Button>}>
        <Field label="Reason (recorded in audit ledger)"><Textarea value={reasonModal?.reason || ''} onChange={(e) => setReasonModal({ ...reasonModal, reason: e.target.value })} /></Field>
      </Modal>
    </>
  );
}
