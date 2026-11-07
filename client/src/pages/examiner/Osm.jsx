import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, Send } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { Alert, Badge, Button, Card, ErrorBox, Loading, PageHeader, cx, label, useAction } from '../../components/ui.jsx';

/** On-Screen Marking for original evaluation and blind revaluation (auto-totalling, every page must be seen). */
export default function Osm({ reval = false }) {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, error, loading } = useApi(reval ? `/evaluation/revaluation/${id}` : `/evaluation/scripts/${id}`);
  const [marks, setMarks] = useState({});
  const [page, setPage] = useState(1);
  const [seen, setSeen] = useState(new Set([1]));
  const started = useRef(Date.now());
  const [run, busy] = useAction();

  const questions = useMemo(() => (data ? (reval ? data.paperQuestions : data.paper_questions) || [] : []), [data, reval]);
  const pages = data?.pages || 24;
  const flagged = new Set(reval ? data?.questions || [] : []);
  useEffect(() => { if (data && !reval && data.question_marks) setMarks(Object.fromEntries(Object.entries(data.question_marks).map(([k, v]) => [k, String(v)]))); }, [data, reval]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const max = Number(reval ? data.max_marks : data.max_marks);
  const bad = (q) => { const v = marks[q.q]; return v !== undefined && v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > q.max || Number(v) * 2 !== Math.round(Number(v) * 2)); };
  const total = questions.reduce((s, q) => s + (bad(q) ? 0 : Number(marks[q.q] || 0)), 0);
  const allSeen = seen.size >= pages;
  const goto = (p) => { const n = Math.min(pages, Math.max(1, p)); setPage(n); setSeen((s) => new Set(s).add(n)); };

  const submit = async () => {
    const body = { questionMarks: Object.fromEntries(questions.map((q) => [q.q, marks[q.q] === undefined || marks[q.q] === '' ? null : Number(marks[q.q])])), durationSec: Math.round((Date.now() - started.current) / 1000), allPagesSeen: true };
    const out = await run(() => api(reval ? `/evaluation/revaluation/${id}` : `/evaluation/scripts/${id}`, { method: 'POST', body }),
      (o) => (reval ? `Submitted · outcome: ${label(o.outcome)}${o.decision ? ` (${label(o.decision)})` : ''}` : `Saved · total ${o.total}`));
    if (out) nav('/examiner');
  };

  return (
    <>
      <Link to="/examiner" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />Queue</Link>
      <PageHeader title={<span>{data.code} · <span className="mono">{data.dummy_no}</span></span>} subtitle={`${data.title} · maximum ${max} marks${reval ? ` · ${label(data.type)}` : ''}`} actions={reval && <Badge tone="violet">Blind revaluation {data.slot === 3 ? '(third examiner)' : ''}</Badge>} />
      {reval && data.reason && <Alert tone="amber" className="mb-4" title="Student's note">{data.reason}</Alert>}
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-3" title={`Answer book · page ${page} of ${pages}`} actions={<>
          <Button size="sm" variant="secondary" icon={ChevronLeft} onClick={() => goto(page - 1)} disabled={page === 1} />
          <Button size="sm" variant="secondary" icon={ChevronRight} onClick={() => goto(page + 1)} disabled={page === pages} />
        </>}>
          {/* Simulated scanned page (no scanner in the demo). In production the scanned image of the page is shown here. */}
          <div className="relative aspect-[1/1.3] w-full overflow-hidden rounded-lg border border-slate-200 bg-[repeating-linear-gradient(white,white_27px,#dbeafe_28px)]">
            <div className="absolute inset-y-0 left-10 w-px bg-rose-200" />
            <p className="absolute left-14 top-4 font-serif text-sm text-slate-400">Answer book {data.dummy_no} — page {page}</p>
            <div className="absolute inset-0 grid place-items-center"><p className="max-w-xs text-center text-sm text-slate-400">Scanned page image appears here.<br />(Demo uses a simulated page.)</p></div>
            {seen.has(page) && <span className="absolute bottom-3 right-3 rotate-[-8deg] rounded border-2 border-emerald-500 px-2 py-0.5 text-xs font-bold text-emerald-600">SEEN</span>}
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
              <button key={p} type="button" onClick={() => goto(p)} className={cx('h-7 w-7 rounded text-xs font-medium', p === page ? 'bg-brand-600 text-white' : seen.has(p) ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500')}>{p}</button>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><Eye className="h-3 w-3" />{seen.size}/{pages} pages seen — every page must be seen before submitting.</p>
        </Card>
        <Card className="lg:col-span-2" title="Question-wise marks" subtitle="Total is computed automatically">
          <ul className="space-y-2">
            {questions.map((q, i) => (
              <li key={q.q} className={cx('flex items-center justify-between gap-3 rounded-lg border p-2', flagged.has(q.q) ? 'border-amber-400 bg-amber-50' : 'border-slate-200')}>
                <span className="text-sm font-semibold">{q.q}{flagged.has(q.q) && <Badge tone="amber" className="ml-2">disputed</Badge>}</span>
                <span className="flex items-center gap-2">
                  <input id={`q-${i}`} inputMode="decimal" value={marks[q.q] ?? ''} onChange={(e) => setMarks({ ...marks, [q.q]: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && document.getElementById(`q-${i + 1}`)?.focus()}
                    className={cx('input w-20 text-center', bad(q) && 'border-rose-500 bg-rose-50')} />
                  <span className="w-8 text-xs text-slate-500">/{q.max}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-lg bg-slate-900 px-4 py-3 text-white"><span className="text-sm">Total</span><span className="text-2xl font-bold">{total}<span className="text-sm text-slate-400">/{max}</span></span></div>
          {!allSeen && <Alert tone="amber" className="mt-3">View all {pages} pages to enable submission.</Alert>}
          <Button className="mt-4 w-full" icon={Send} loading={busy} disabled={!allSeen || questions.some(bad)} onClick={submit}>{reval ? 'Submit revaluation' : 'Submit evaluation'}</Button>
          <Button className="mt-2 w-full" variant="ghost" size="sm" onClick={() => { setSeen(new Set(Array.from({ length: pages }, (_, i) => i + 1))); }}>Mark all pages seen (demo shortcut)</Button>
        </Card>
      </div>
    </>
  );
}
