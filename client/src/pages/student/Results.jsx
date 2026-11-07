import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, GraduationCap, Scale } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { openPdf, useApi } from '../../api.js';
import { Alert, Badge, Button, Card, Empty, ErrorBox, GradeBadge, Loading, PageHeader, Tabs, num, fmtDate, useToast } from '../../components/ui.jsx';

export default function StudentResults() {
  const { data, error, loading } = useApi('/student/results');
  const [tab, setTab] = useState(null);
  const toast = useToast();
  useEffect(() => { if (data?.semesters?.length && tab === null) setTab(data.semesters[0].id); }, [data, tab]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!data.semesters.length) return <><PageHeader title="My Results" /><Card><Empty icon={GraduationCap} title="No results published yet" /></Card></>;
  const sem = data.semesters.find((s) => s.id === tab) || data.semesters[0];
  const chart = sem.courses.filter((c) => c.total !== null).map((c) => ({ name: c.code, You: Number(((c.total / c.max) * 100).toFixed(1)), 'Class avg': Number(data.classAverages[c.code] || 0) }));

  return (
    <>
      <PageHeader
        title="My Results"
        subtitle="Grade cards are digitally signed and carry a QR code for verification"
        actions={sem.document && <Button icon={Download} onClick={() => openPdf(`/documents/${sem.document.docNo}.pdf`).catch((e) => toast(e.message, 'red'))}>Download grade card</Button>}
      />
      <Tabs value={sem.id} onChange={setTab} tabs={data.semesters.map((s) => ({ value: s.id, label: `Semester ${s.semester_no}` }))} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[['Result', <Badge key="r">{sem.result_status}</Badge>], ['SGPA', num(sem.sgpa)], ['CGPA', num(sem.cgpa)], ['Credits', `${sem.credits_earned}/${sem.credits_registered}`], ['Class', sem.class_award || '—']].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</p>
            <div className="mt-1 text-lg font-bold">{v}</div>
          </div>
        ))}
      </div>
      {sem.version > 1 && <Alert tone="amber" className="mt-4" title={`Revised result (version ${sem.version})`}>{sem.change_reason || 'This result was updated after publication.'} The earlier grade card is marked superseded.</Alert>}

      <Card className="mt-5" title={sem.session_name} subtitle={`Published ${fmtDate(sem.published_at)}${sem.document ? ` · Document ${sem.document.docNo} (v${sem.document.version})` : ''}`} bodyClass="p-0 sm:p-0">
        <div className="@container">
        {/* Wide card: table */}
        <div className="hidden overflow-x-auto @3xl:block">
          <table className="table">
            <thead><tr><th>Code</th><th>Course</th><th>Credits</th><th>Internal</th><th>External</th><th>Total</th><th>Grade</th><th>GP</th><th>Status</th></tr></thead>
            <tbody>
              {sem.courses.map((c) => (
                <tr key={c.code}>
                  <td className="font-semibold">{c.code}</td><td>{c.title}</td><td>{c.credits}</td><td>{num(c.internal, 0)}</td><td>{num(c.external, 0)}</td>
                  <td>{c.total === null ? 'RR' : <>{num(c.total, 0)}{c.grace > 0 && <span title={`Grace ${c.grace}`} className="text-amber-600">*</span>}<span className="text-slate-400">/{num(c.max, 0)}</span></>}</td>
                  <td><GradeBadge grade={c.grade} /></td><td>{c.gp ?? '—'}</td>
                  <td><Badge>{c.status === 'RLE' ? 'RESERVED' : c.status}</Badge>{c.version > 1 && <Badge tone="violet" className="ml-1">revised</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Narrow card: stacked cards */}
        <ul className="divide-y divide-slate-100 @3xl:hidden">
          {sem.courses.map((c) => (
            <li key={c.code} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">{c.code} <span className="text-xs font-normal text-slate-500">· {c.credits} cr</span></p>
                <p className="truncate text-sm text-slate-600">{c.title}</p>
                <p className="mt-1 text-xs text-slate-500">Int {num(c.internal, 0)} · Ext {num(c.external, 0)} · Total {c.total === null ? 'RR' : `${num(c.total, 0)}${c.grace > 0 ? '*' : ''}/${num(c.max, 0)}`}</p>
              </div>
              <div className="flex flex-col items-end gap-1"><GradeBadge grade={c.grade} /><Badge>{c.status === 'RLE' ? 'RESERVED' : c.status}</Badge></div>
            </li>
          ))}
        </ul>
        </div>
        <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">* grace marks applied as per ordinance · RR = result reserved (marks pending)</p>
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="You vs class average (%)" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={chart} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" fontSize={11} /><YAxis domain={[0, 100]} fontSize={11} /><Tooltip /><Legend />
                <Bar dataKey="You" fill="#2453d6" radius={[4, 4, 0, 0]} /><Bar dataKey="Class avg" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Not satisfied with a mark?" icon={Scale}>
          <p className="text-sm text-slate-600">Apply online for a scan copy of your answer book, re-totalling, full revaluation or <b>question-level revaluation</b>. Every step is tracked with timelines and SLAs.</p>
          <Link to="/student/services" className="mt-4 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">Post-result services</Link>
        </Card>
      </div>
    </>
  );
}
