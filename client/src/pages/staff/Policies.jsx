import { useState } from 'react';
import { FlaskConical, Pencil, Power, Settings2 } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Alert, Badge, Button, Card, Empty, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Textarea, fmtDate, label, num, useAction } from '../../components/ui.jsx';

export default function Policies() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi('/policies');
  const sessions = useApi('/results/sessions');
  const [view, setView] = useState(null);
  const [edit, setEdit] = useState(null);
  const [sim, setSim] = useState(null);
  const [run, busy] = useAction();
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  const open = async (id) => setView(await api(`/policies/${id}`));
  const startEdit = () => setEdit({ code: view.code, name: view.name, json: JSON.stringify(view.rules, null, 2) });
  const saveDraft = async () => {
    let rules;
    try { rules = JSON.parse(edit.json); } catch (e) { return run(() => Promise.reject(new Error(`Invalid JSON: ${e.message}`))); }
    const ok = await run(() => api('/policies', { method: 'POST', body: { code: edit.code, name: edit.name, rules } }), (o) => `Draft v${o.version} created`);
    if (ok) { setEdit(null); setView(null); reload(); }
    return ok;
  };
  const simulate = async (p) => {
    const s = sessions.data?.find((x) => x.last_run) || sessions.data?.[0];
    setSim({ policy: p, sessionId: s?.id, result: null });
  };
  const runSim = async () => {
    const result = await run(() => api(`/policies/${sim.policy.id}/simulate`, { method: 'POST', body: { sessionId: Number(sim.sessionId) } }));
    if (result) setSim({ ...sim, result });
  };
  const activate = (p) => window.confirm(`Activate ${p.code} v${p.version}? The current active version will be retired. Already-published results are NOT changed.`)
    && run(() => api(`/policies/${p.id}/activate`, { method: 'POST' }), 'Policy activated').then(reload);

  const r = view?.rules;
  return (
    <>
      <PageHeader title="Ordinance Policies" subtitle="Ordinance-as-Configuration: passing, grading, grace, ATKT and revaluation rules are versioned data, not code" />
      <Card bodyClass="p-0 sm:p-0">
        {data.length === 0 ? <Empty icon={Settings2} title="No policies" /> : (
          <ul className="divide-y divide-slate-100">
            {data.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="font-semibold">{p.code} <span className="text-sm font-normal text-slate-500">v{p.version}</span> · {p.name}</p>
                  <p className="text-xs text-slate-500">Schemes: {p.schemes || '—'} · effective {fmtDate(p.effective_from)} · created {fmtDate(p.created_at)}{p.created_by ? ` by ${p.created_by}` : ''}</p></div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{p.status}</Badge>
                  <Button size="sm" variant="secondary" onClick={() => open(p.id)}>View</Button>
                  <Button size="sm" variant="secondary" icon={FlaskConical} onClick={() => simulate(p)}>Simulate</Button>
                  {user.role === 'COE' && p.status === 'DRAFT' && <Button size="sm" icon={Power} onClick={() => activate(p)}>Activate</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal wide open={!!view} onClose={() => setView(null)} title={view && `${view.code} v${view.version} — ${view.name}`} footer={user.role === 'COE' && <Button icon={Pencil} onClick={startEdit}>Create new version from this</Button>}>
        {r && (
          <div className="grid gap-4 md:grid-cols-2">
            <Card title="Grade scale">
              <table className="table"><thead><tr><th>Grade</th><th>Min %</th><th>GP</th></tr></thead><tbody>{r.gradeScale.map((g) => <tr key={g.grade}><td className="font-bold">{g.grade}</td><td>{g.minPct}</td><td>{g.gp}</td></tr>)}</tbody></table>
            </Card>
            <div className="space-y-4">
              <Card title="Passing & grading"><p className="text-sm">Mode <b>{r.grading.mode}</b> · overall minimum <b>{r.passing.totalMinPct}%</b> · ATKT up to <b>{r.atkt.maxFailedCourses}</b> failed course(s)</p></Card>
              <Card title="Grace"><p className="text-sm">{r.grace.enabled ? <>Up to <b>{r.grace.maxPerCourse}</b>/course, <b>{r.grace.maxPerSemester}</b>/semester, max <b>{r.grace.maxCourses}</b> courses on {r.grace.components.join(', ')}</> : 'Disabled'}</p></Card>
              <Card title="Revaluation">
                <ul className="space-y-1 text-sm">
                  <li>Mode: <b>{r.revaluation.mode}</b> revaluer</li>
                  <li>Accept new marks only if change &gt; <b>{r.revaluation.acceptIfChangePctOfMaxGreaterThan}%</b> of max</li>
                  <li>Third examiner if revaluers differ &gt; <b>{r.revaluation.thirdExaminerIfRevaluersDifferPct}%</b>; senior referral if increase &gt; <b>{r.revaluation.seniorReferralIfIncreasePct}%</b></li>
                  <li>Decrease: <b>{label(r.revaluation.allowDecrease)}</b> · refund if change ≥ <b>{r.revaluation.refund.fullIfChangePctOfMax}%</b>{r.revaluation.refund.fullIfStatusChange && ' or status changes'}</li>
                  <li>Fees: {Object.entries(r.services.fees).map(([k, v]) => `${label(k)} ₹${v}`).join(' · ')}</li>
                </ul>
              </Card>
            </div>
          </div>
        )}
      </Modal>

      <Modal wide open={!!edit} onClose={() => setEdit(null)} title="New policy version (draft)" footer={<Button loading={busy} onClick={saveDraft}>Save draft</Button>}>
        {edit && (
          <div className="space-y-4">
            <Alert>Edit the rules JSON. The server validates it; the new version stays a <b>draft</b> until you simulate and activate it.</Alert>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Code"><Input value={edit.code} disabled /></Field><Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field></div>
            <Textarea rows={22} className="mono text-xs" value={edit.json} onChange={(e) => setEdit({ ...edit, json: e.target.value })} />
          </div>
        )}
      </Modal>

      <Modal wide open={!!sim} onClose={() => setSim(null)} title={sim && `What-if simulation · ${sim.policy.code} v${sim.policy.version}`} footer={<Button icon={FlaskConical} loading={busy} onClick={runSim}>Run simulation</Button>}>
        {sim && (
          <div className="space-y-4">
            <Field label="Session to simulate on"><Select value={sim.sessionId || ''} onChange={(e) => setSim({ ...sim, sessionId: e.target.value, result: null })}>{(sessions.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
            <p className="text-xs text-slate-500">Results are computed in memory with this policy and compared with the ACTIVE policy. Nothing is saved.</p>
            {sim.result && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[['Active', sim.result.active], ['Simulated', sim.result.simulated]].map(([k, v]) => (
                    <div key={k} className="rounded-lg border p-3 text-sm"><p className="font-semibold">{k} · {v.policy.code} v{v.policy.version}</p>
                      <p>Pass {num(v.summary.passPct, 1)}% · avg SGPA {num(v.summary.avgSgpa)} · grace to {v.summary.counts.graceApplied}</p>
                      <p className="text-xs text-slate-500">PASS {v.summary.counts.PASS} · ATKT {v.summary.counts.ATKT} · FAIL {v.summary.counts.FAIL} · RESERVED {v.summary.counts.RESERVED}</p></div>
                  ))}
                </div>
                <p className="text-sm font-semibold">{sim.result.changedStudents} student(s) would change</p>
                {sim.result.changes.length > 0 && (
                  <div className="max-h-64 overflow-auto"><table className="table"><thead><tr><th>PRN</th><th>Name</th><th>SGPA</th><th>Status</th></tr></thead>
                    <tbody>{sim.result.changes.map((c) => <tr key={c.prn}><td className="mono text-xs">{c.prn}</td><td>{c.name}</td><td>{num(c.sgpaBefore)} → <b>{num(c.sgpaAfter)}</b></td><td>{c.statusBefore} → <b>{c.statusAfter}</b></td></tr>)}</tbody></table></div>
                )}
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
