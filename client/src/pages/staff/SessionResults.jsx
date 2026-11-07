import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Cpu, Megaphone, ShieldCheck } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { Alert, Badge, Button, Card, DataTable, Empty, ErrorBox, Field, GradeBadge, Input, Loading, Modal, PageHeader, Tabs, Textarea, cx, fmtDate, fmtDateTime, label, num, useAction } from '../../components/ui.jsx';

const STEPS = ['MARKS_ENTRY', 'PROCESSED', 'APPROVED', 'PUBLISHED'];
const STEP_LABEL = { MARKS_ENTRY: 'Marks capture', PROCESSED: 'Processed & scrutinised', APPROVED: 'Approved by CoE', PUBLISHED: 'Published' };

export default function SessionResults() {
  const { id } = useParams();
  const sessions = useApi('/results/sessions');
  const checks = useApi(`/results/checks?sessionId=${id}`);
  const register = useApi(`/results/register?sessionId=${id}`);
  const progress = useApi(`/evaluation/progress?sessionId=${id}`);
  const [tab, setTab] = useState('overview');
  const [resolve, setResolve] = useState(null);
  const [approve, setApprove] = useState(null);
  const [windows, setWindows] = useState(null);
  const [run, busy] = useAction();

  if (sessions.loading || checks.loading) return <Loading />;
  if (sessions.error) return <ErrorBox error={sessions.error} />;
  const s = sessions.data.find((x) => String(x.id) === id);
  if (!s) return <ErrorBox error={new Error('Session not found')} />;
  const reloadAll = () => { sessions.reload(); checks.reload(); register.reload(); progress.reload(); };
  const flags = checks.data?.flags || [];
  const open = flags.filter((f) => !f.resolution && f.severity !== 'INFO');
  const blockers = flags.filter((f) => f.severity === 'BLOCKER');
  const summary = checks.data?.run?.summary;
  const stepIdx = STEPS.indexOf(s.status);

  const process = () => run(() => api('/results/process', { method: 'POST', body: { sessionId: s.id } }), (o) => `Processed ${o.summary.counts.students} students in ${o.durationMs} ms · ${o.flags} flag(s)`).then((o) => { if (o) { reloadAll(); setTab('scrutiny'); } });
  const doApprove = () => run(() => api('/results/approve', { method: 'POST', body: { sessionId: s.id, comment: approve.comment } }), 'Results approved — snapshot hash recorded').then((o) => { if (o) { setApprove(null); reloadAll(); } });
  const publish = () => window.confirm('Publish results to all students? Signed grade cards will be issued.') && run(() => api('/results/publish', { method: 'POST', body: { sessionId: s.id } }), (o) => `Published ${o.published} results`).then((o) => o && reloadAll());
  const doResolve = () => run(() => api(`/results/flags/${resolve.id}/resolve`, { method: 'POST', body: { resolution: resolve.resolution, note: resolve.note } }), 'Flag reviewed').then((o) => { if (o) { setResolve(null); checks.reload(); sessions.reload(); } });
  const saveWindows = () => run(() => api(`/results/sessions/${s.id}`, { method: 'PATCH', body: windows }), 'Windows updated').then((o) => { if (o) { setWindows(null); sessions.reload(); } });

  return (
    <>
      <Link to="/staff/sessions" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />Sessions</Link>
      <PageHeader title={s.name} subtitle={`${s.code} · ${s.programme} · ${s.students} students`}
        actions={<>
          {s.status !== 'PUBLISHED' && <Button icon={Cpu} loading={busy} onClick={process}>{s.status === 'MARKS_ENTRY' ? 'Process results' : 'Re-process'}</Button>}
          {s.status === 'PROCESSED' && <Button variant="success" icon={CheckCircle2} disabled={open.length > 0 || blockers.length > 0} onClick={() => setApprove({ comment: '' })}>Approve</Button>}
          {s.status === 'APPROVED' && <Button variant="success" icon={Megaphone} loading={busy} onClick={publish}>Publish</Button>}
          {s.status === 'PUBLISHED' && <Button variant="secondary" onClick={() => setWindows({ photocopyWindowEnd: s.photocopy_window_end, revaluationWindowEnd: s.revaluation_window_end })}>Service windows</Button>}
        </>}
      />

      <ol className="mb-5 grid grid-cols-2 gap-2 md:grid-cols-4">
        {STEPS.map((st, i) => (
          <li key={st} className={cx('rounded-lg border px-3 py-2 text-sm', i < stepIdx ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : i === stepIdx ? 'border-brand-300 bg-brand-50 font-semibold text-brand-800' : 'border-slate-200 bg-white text-slate-500')}>
            <span className="mr-1 text-xs">{i + 1}.</span>{STEP_LABEL[st]}
          </li>
        ))}
      </ol>
      {s.status === 'PROCESSED' && (open.length > 0 || blockers.length > 0) && <Alert tone="amber" className="mb-4" title="Approval blocked">{blockers.length} blocker(s) and {open.length} unreviewed flag(s). Review every warning in the Scrutiny tab (or fix the data and re-process).</Alert>}
      {s.status === 'PUBLISHED' && <Alert tone="green" className="mb-4" title="Published">Scan-copy / re-totalling window until <b>{fmtDate(s.photocopy_window_end)}</b>; revaluation window until <b>{fmtDate(s.revaluation_window_end)}</b>.</Alert>}

      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'scrutiny', label: `Scrutiny (${flags.length})` }, { value: 'register', label: 'Tabulation register' }, { value: 'evaluation', label: 'Evaluation progress' }, { value: 'approvals', label: 'Approvals' }]} />

      {tab === 'overview' && (summary ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card title="Last processing run" subtitle={`${fmtDateTime(checks.data.run.created_at)} · ${checks.data.run.duration_ms} ms · policy ${checks.data.run.policy_code} v${checks.data.run.policy_version}`}>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {Object.entries(summary.counts).map(([k, v]) => <div key={k}><dt className="label">{label(k)}</dt><dd className="text-lg font-bold">{v}</dd></div>)}
              <div><dt className="label">Pass %</dt><dd className="text-lg font-bold">{num(summary.passPct, 1)}%</dd></div>
              <div><dt className="label">Average SGPA</dt><dd className="text-lg font-bold">{num(summary.avgSgpa)}</dd></div>
            </dl>
          </Card>
          <Card title="Course-wise" className="lg:col-span-2" bodyClass="p-0 sm:p-0">
            <DataTable rows={summary.courses} rowKey={(c) => c.courseCode} columns={[
              { key: 'courseCode', label: 'Course', className: 'font-semibold', mobile: 'title' },
              { key: 'appeared', label: 'Appeared' }, { key: 'passed', label: 'Passed' },
              { key: 'passPct', label: 'Pass %', mobile: 'badge', render: (c) => <span className="font-semibold">{num(c.passPct, 1)}%</span> },
              { key: 'reserved', label: 'Reserved' },
              { key: 'grades', label: 'Grades', className: 'text-xs text-slate-600', render: (c) => Object.entries(c.grades).sort().map(([g, n]) => `${g}:${n}`).join('  ') },
            ]} />
          </Card>
        </div>
      ) : <Card><Empty icon={Cpu} title="Not processed yet">Click <b>Process results</b>. Faculty marks count only after HoD approval (locked); OSM marks count once evaluated. Missing marks produce “Result Reserved”.</Empty></Card>)}

      {tab === 'scrutiny' && (
        <Card title="Pre-publication scrutiny" icon={ShieldCheck} subtitle="Consistency checks (blockers) and statistical anomaly detection (warnings)" bodyClass="p-0 sm:p-0">
          {flags.length === 0 ? <Empty title={summary ? 'No issues found' : 'Run processing first'} /> : (
            <ul className="divide-y divide-slate-100">
              {flags.map((f) => (
                <li key={f.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><Badge>{f.severity}</Badge><span className="mono text-xs text-slate-500">{f.check_code}</span><span className="text-xs text-slate-500">score {num(f.score, 2)}</span></div>
                    <p className="mt-1 text-sm">{f.message}</p>
                    {f.resolution_note && <p className="mt-1 text-xs text-emerald-700">Reviewed{f.resolved_by_name ? ` by ${f.resolved_by_name}` : ''}: {f.resolution_note}</p>}
                  </div>
                  {f.severity === 'WARNING' && !f.resolution && s.status !== 'PUBLISHED' && <Button size="sm" variant="secondary" onClick={() => setResolve({ id: f.id, message: f.message, resolution: 'VALID', note: '' })}>Review</Button>}
                  {f.resolution && <Badge tone="green">reviewed</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'register' && (
        <Card title="Tabulation register" subtitle="Wide grid: swipe sideways on small screens — PRN stays pinned" bodyClass="p-0 sm:p-0">
          {register.loading ? <Loading /> : !register.data?.length ? <Empty title="No results computed" /> : (
            <div className="max-h-[70vh] overflow-auto">
              <table className="table">
                <thead className="sticky top-0 z-20"><tr><th className="sticky left-0 z-10">PRN</th><th>Name</th>{register.data[0].courses?.map((c) => <th key={c.code}>{c.code}</th>)}<th>SGPA</th><th>CGPA</th><th>Result</th><th>v</th></tr></thead>
                <tbody>{register.data.map((r) => (
                  <tr key={r.id}>
                    <td className="mono sticky left-0 z-10 bg-white text-xs">{r.prn}</td><td className="whitespace-nowrap">{r.full_name}</td>
                    {r.courses?.map((c) => <td key={c.code} title={`${c.total ?? 'RR'}${c.grace > 0 ? ` (+${c.grace} grace)` : ''}`}><GradeBadge grade={c.grade} />{c.grace > 0 && <span className="text-amber-600">*</span>}</td>)}
                    <td className="font-semibold">{num(r.sgpa)}</td><td>{num(r.cgpa)}</td><td><Badge>{r.result_status}</Badge></td><td className="text-xs text-slate-500">{r.version}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'evaluation' && (
        <Card title="On-screen evaluation progress" bodyClass="p-0 sm:p-0">
          {!progress.data?.length ? <Empty title="No coded answer scripts" /> : (
            <DataTable rows={progress.data} rowKey={(p) => `${p.code}-${p.examiner}`} columns={[
              { key: 'code', label: 'Course', className: 'font-semibold', mobile: 'title' },
              { key: 'examiner', label: 'Examiner', mobile: 'subtitle' },
              { key: 'evaluated', label: 'Evaluated', mobile: 'badge', render: (p) => <Badge tone={p.evaluated === p.assigned ? 'green' : 'amber'}>{`${p.evaluated}/${p.assigned}`}</Badge> },
              { key: 'mean_pct', label: 'Mean %', render: (p) => num(p.mean_pct, 1) },
              { key: 'avg_minutes', label: 'Avg minutes', render: (p) => num(p.avg_minutes, 1) },
            ]} />
          )}
        </Card>
      )}

      {tab === 'approvals' && (
        <Card title="Approval trail" subtitle="Each approval stores a SHA-256 snapshot hash; publishing is refused if results changed after approval">
          {!checks.data?.approvals?.length ? <Empty title="No approvals yet" /> : (
            <ul className="divide-y divide-slate-100 text-sm">{checks.data.approvals.map((a) => (
              <li key={a.id} className="py-3"><div className="flex flex-wrap items-center gap-2"><Badge>{a.action}</Badge><span>{a.full_name || 'System'}</span><span className="text-xs text-slate-500">{fmtDateTime(a.created_at)}</span></div>
                <p className="mono mt-1 break-all text-xs text-slate-500">{a.snapshot_hash}</p>{a.comment && <p className="mt-1 text-slate-600">{a.comment}</p>}</li>
            ))}</ul>
          )}
        </Card>
      )}

      <Modal open={!!resolve} onClose={() => setResolve(null)} title="Review scrutiny flag" footer={<Button loading={busy} onClick={doResolve}>Save review</Button>}>
        {resolve && (
          <div className="space-y-4">
            <p className="rounded-lg bg-slate-50 p-3 text-sm">{resolve.message}</p>
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="radio" className="accent-brand-600" checked={resolve.resolution === 'VALID'} onChange={() => setResolve({ ...resolve, resolution: 'VALID' })} />Verified — data is correct</label>
              <label className="flex items-center gap-2"><input type="radio" className="accent-brand-600" checked={resolve.resolution === 'WILL_CORRECT'} onChange={() => setResolve({ ...resolve, resolution: 'WILL_CORRECT' })} />Will correct & re-process</label>
            </div>
            <Field label="Reviewer note (recorded in audit ledger)"><Textarea value={resolve.note} onChange={(e) => setResolve({ ...resolve, note: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
      <Modal open={!!approve} onClose={() => setApprove(null)} title="Approve results" footer={<Button variant="success" loading={busy} onClick={doApprove}>Approve</Button>}>
        <p className="mb-3 text-sm text-slate-600">A SHA-256 snapshot of all current results will be recorded. If anything changes before publication, publishing will be refused.</p>
        <Field label="Comment"><Textarea value={approve?.comment || ''} onChange={(e) => setApprove({ comment: e.target.value })} /></Field>
      </Modal>
      <Modal open={!!windows} onClose={() => setWindows(null)} title="Post-result service windows" footer={<Button loading={busy} onClick={saveWindows}>Save</Button>}>
        {windows && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Scan copy & re-totalling until"><Input type="date" value={windows.photocopyWindowEnd || ''} onChange={(e) => setWindows({ ...windows, photocopyWindowEnd: e.target.value })} /></Field>
            <Field label="Revaluation until"><Input type="date" value={windows.revaluationWindowEnd || ''} onChange={(e) => setWindows({ ...windows, revaluationWindowEnd: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </>
  );
}
