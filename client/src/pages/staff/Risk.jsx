import { useEffect, useState } from 'react';
import { Activity, Brain } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Button, Card, Empty, ErrorBox, Loading, PageHeader, Select, cx, num, useAction } from '../../components/ui.jsx';

export default function Risk() {
  const { user } = useAuth();
  const sessions = useApi(user.role === 'FACULTY' || user.role === 'HOD' ? '/marks/sheets' : '/results/sessions');
  const [sid, setSid] = useState('');
  const options = (sessions.data || []).reduce((acc, s) => {
    const id = s.session_id ?? s.id; const status = s.session_status ?? s.status; const name = s.session_name ?? s.name;
    if (!acc.find((x) => x.id === id)) acc.push({ id, name, status });
    return acc;
  }, []);
  useEffect(() => { if (!sid && options.length) setSid(String((options.find((o) => o.status !== 'PUBLISHED') || options[0]).id)); }, [options, sid]);
  const { data, error, loading, reload } = useApi(sid ? `/analytics/risk?sessionId=${sid}` : null);
  const [band, setBand] = useState('HIGH');
  const [run, busy] = useAction();
  if (sessions.loading) return <Loading />;
  const m = data?.model;
  const list = (data?.predictions || []).filter((p) => !band || p.risk_band === band);

  return (
    <>
      <PageHeader title="Early-Warning System" subtitle="Explainable at-risk prediction from attendance and internal assessment — for timely mentoring, never for penalties"
        actions={<>
          <Select value={sid} onChange={(e) => setSid(e.target.value)} className="w-full sm:w-auto">{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
          {['COE', 'ADMIN'].includes(user.role) && <Button icon={Brain} loading={busy} onClick={() => run(() => api('/analytics/risk/run', { method: 'POST', body: { sessionId: Number(sid) } }), (o) => `Model ${o.version}: F1 ${o.metrics.f1}, AUC ${o.metrics.auc}, ${o.scored} scored`).then((o) => o && reload())}>Retrain & score</Button>}
        </>} />
      {m && (
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-6">
          {[['Model', m.version], ['Trained on', `${m.trainedOn} results`], ['Accuracy', m.metrics.accuracy], ['Recall (at-risk)', m.metrics.recall], ['F1', m.metrics.f1], ['ROC-AUC', m.metrics.auc]].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-white p-3"><p className="label">{k}</p><p className="truncate text-sm font-bold">{v ?? '—'}</p></div>
          ))}
        </div>
      )}
      <Card title="Students needing attention" icon={Activity} actions={<Select value={band} onChange={(e) => setBand(e.target.value)} className="w-auto"><option value="HIGH">High risk</option><option value="MEDIUM">Medium risk</option><option value="">All</option></Select>} bodyClass="p-0 sm:p-0">
        {loading ? <Loading /> : error ? <ErrorBox error={error} /> : list.length === 0 ? <Empty title="No predictions for this filter">Predictions are generated for sessions whose end-semester results are not yet published.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {list.map((p) => (
              <li key={`${p.prn}-${p.code}`} className="grid gap-3 p-4 md:grid-cols-[1fr_auto_18rem] md:items-center">
                <div><p className="font-semibold">{p.full_name} <span className="mono text-xs font-normal text-slate-500">{p.prn}</span></p><p className="text-sm text-slate-600">{p.code} · {p.title}</p></div>
                <div className="flex items-center gap-2"><Badge>{p.risk_band}</Badge><span className="text-sm font-semibold">{Math.round(p.probability * 100)}%</span></div>
                <div className="space-y-1">
                  {p.factors.map((f) => (
                    <div key={f.feature} className="flex items-center gap-2 text-xs">
                      <span className="w-40 truncate text-slate-600">{f.label} ({num(f.value, 0)})</span>
                      <div className="relative h-2 flex-1 rounded bg-slate-100"><div className={cx('absolute top-0 h-2 rounded', f.contribution > 0 ? 'left-1/2 bg-rose-500' : 'right-1/2 bg-emerald-500')} style={{ width: `${Math.min(50, Math.abs(f.contribution) * 25)}%` }} /></div>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">Bars show each factor's contribution to the risk score (red raises risk, green lowers it). For this logistic model the contributions are exact SHAP values relative to the training average.</p>
    </>
  );
}
