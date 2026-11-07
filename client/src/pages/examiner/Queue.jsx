import { Link } from 'react-router-dom';
import { BookOpenCheck, CheckCircle2, RefreshCcw } from 'lucide-react';
import { useApi } from '../../api.js';
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Stat, fmtDate, label } from '../../components/ui.jsx';

export default function ExaminerQueue() {
  const { data, error, loading } = useApi('/evaluation/queue');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const pending = data.scripts.filter((s) => s.total === null);
  const done = data.scripts.filter((s) => s.total !== null);
  return (
    <>
      <PageHeader title="Evaluation Queue" subtitle="Answer books are masked — you see only the dummy number, never the student's identity" />
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Stat label="To evaluate" value={pending.length} icon={BookOpenCheck} tone={pending.length ? 'amber' : 'green'} />
        <Stat label="Evaluated" value={done.length} icon={CheckCircle2} tone="green" />
        <Stat label="Revaluation" value={data.revaluation.length} icon={RefreshCcw} tone={data.revaluation.length ? 'red' : 'green'} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Revaluation assignments" subtitle="Blind re-evaluation — original marks are hidden" icon={RefreshCcw} bodyClass="p-0 sm:p-0">
          {data.revaluation.length === 0 ? <Empty title="No revaluation scripts" /> : (
            <ul className="divide-y divide-slate-100">{data.revaluation.map((r) => (
              <li key={r.item_id}><Link to={`/examiner/revaluation/${r.item_id}`} className="flex items-center justify-between gap-2 p-4 hover:bg-slate-50">
                <div><p className="font-semibold">{r.code} · <span className="mono">{r.dummy_no}</span></p><p className="text-xs text-slate-500">{label(r.type)}{r.questions?.length ? ` · flagged ${r.questions.join(', ')}` : ''} · due {fmtDate(r.sla_due_at)}</p></div>
                <Badge>{r.slot === 3 ? 'THIRD_EXAMINER' : 'ASSIGNED'}</Badge>
              </Link></li>
            ))}</ul>
          )}
        </Card>
        <Card title="Answer books" subtitle="On-screen marking" icon={BookOpenCheck} bodyClass="p-0 sm:p-0">
          {data.scripts.length === 0 ? <Empty title="No scripts allocated" /> : (
            <ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto">{data.scripts.map((s) => (
              <li key={s.id}><Link to={`/examiner/script/${s.id}`} className="flex items-center justify-between gap-2 p-4 hover:bg-slate-50">
                <div><p className="font-semibold">{s.code} · <span className="mono">{s.dummy_no}</span></p><p className="text-xs text-slate-500">{s.session_name}</p></div>
                {s.total === null ? <Badge tone="amber">Pending</Badge> : <Badge tone="green">{`${Number(s.total)}/${Number(s.max_marks)}`}</Badge>}
              </Link></li>
            ))}</ul>
          )}
        </Card>
      </div>
    </>
  );
}
