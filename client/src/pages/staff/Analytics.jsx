import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi } from '../../api.js';
import { Badge, Card, DataTable, Empty, ErrorBox, Loading, PageHeader, Select, num } from '../../components/ui.jsx';

const GRADE_ORDER = ['O', 'A+', 'A', 'B+', 'B', 'C', 'P', 'F', 'Ab'];
const STATUS_COLORS = { PASS: '#10b981', ATKT: '#f59e0b', FAIL: '#e11d48', RESERVED: '#94a3b8', ABSENT: '#64748b' };

export default function Analytics() {
  const sessions = useApi('/results/sessions');
  const [sid, setSid] = useState('');
  useEffect(() => { if (!sid && sessions.data?.length) setSid(String((sessions.data.find((s) => s.last_run) || sessions.data[0]).id)); }, [sessions.data, sid]);
  const { data, error, loading } = useApi(sid ? `/analytics/overview?sessionId=${sid}` : null);
  if (sessions.loading) return <Loading />;
  if (sessions.error) return <ErrorBox error={sessions.error} />;
  const grades = data ? GRADE_ORDER.map((g) => ({ grade: g, n: data.grades.find((x) => x.grade === g)?.n || 0 })).filter((g) => g.n) : [];

  return (
    <>
      <PageHeader title="Result Analytics" subtitle="Pass rates, grade distributions, examiner behaviour and trends"
        actions={<Select value={sid} onChange={(e) => setSid(e.target.value)} className="w-full sm:w-auto">{sessions.data.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>} />
      {loading || !data ? <Loading /> : error ? <ErrorBox error={error} /> : data.status.length === 0 ? <Card><Empty icon={BarChart3} title="No processed results for this session yet" /></Card> : (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Result status">
            <div className="h-64"><ResponsiveContainer><PieChart>
              <Pie data={data.status} dataKey="n" nameKey="status" innerRadius={55} outerRadius={90} paddingAngle={2} label={({ status, n }) => `${status} ${n}`}>
                {data.status.map((s) => <Cell key={s.status} fill={STATUS_COLORS[s.status] || '#94a3b8'} />)}
              </Pie><Tooltip /></PieChart></ResponsiveContainer></div>
          </Card>
          <Card title="Grade distribution (all courses)">
            <div className="h-64"><ResponsiveContainer><BarChart data={grades} margin={{ left: -20 }}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="grade" /><YAxis allowDecimals={false} /><Tooltip />
              <Bar dataKey="n" name="Students" radius={[4, 4, 0, 0]}>{grades.map((g) => <Cell key={g.grade} fill={['F', 'Ab'].includes(g.grade) ? '#e11d48' : '#2453d6'} />)}</Bar></BarChart></ResponsiveContainer></div>
          </Card>
          <Card title="Course pass % and average %" className="lg:col-span-2">
            <div className="h-72"><ResponsiveContainer><BarChart data={data.courses.map((c) => ({ ...c, pass_pct: Number(c.pass_pct), avg_pct: Number(c.avg_pct) }))} margin={{ left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="code" fontSize={11} /><YAxis domain={[0, 100]} /><Tooltip /><Legend />
              <Bar dataKey="pass_pct" name="Pass %" fill="#10b981" radius={[4, 4, 0, 0]} /><Bar dataKey="avg_pct" name="Average %" fill="#2453d6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
            <div className="-mx-4 mt-4 border-t border-slate-100 sm:-mx-5">
              <DataTable rows={data.courses} rowKey={(c) => c.code} columns={[
                { key: 'code', label: 'Course', className: 'font-semibold', mobile: 'title' },
                { key: 'title', label: 'Title', mobile: 'subtitle' },
                { key: 'appeared', label: 'Appeared' },
                { key: 'pass_pct', label: 'Pass %', render: (c) => num(c.pass_pct, 1) },
                { key: 'avg_internal', label: 'Avg internal', render: (c) => num(c.avg_internal, 1) },
                { key: 'avg_external', label: 'Avg external', render: (c) => num(c.avg_external, 1) },
                { key: 'int_ext_corr', label: 'Int–Ext r', render: (c) => num(c.int_ext_corr, 2) },
              ]} />
            </div>
          </Card>
          <Card title="Examiner leniency / strictness (z-score)" subtitle="|z| > 3 is flagged during scrutiny" bodyClass="p-0 sm:p-0">
            {!data.examinerStats.length ? <Empty title="No OSM data" /> : (
              <DataTable maxHeight="20rem" rows={[...data.examinerStats].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))} rowKey={(e) => `${e.courseCode}-${e.examinerId}`} columns={[
                { key: 'examinerName', label: 'Examiner', mobile: 'title' },
                { key: 'courseCode', label: 'Course', mobile: 'subtitle' },
                { key: 'n', label: 'Scripts' },
                { key: 'meanPct', label: 'Mean %', render: (e) => num(e.meanPct, 1) },
                { key: 'courseMeanPct', label: 'Course %', render: (e) => num(e.courseMeanPct, 1) },
                { key: 'z', label: 'z', mobile: 'badge', render: (e) => (Math.abs(e.z) > 3 ? <Badge tone="red">{`z ${num(e.z, 2)}`}</Badge> : <span className="text-sm">z {num(e.z, 2)}</span>) },
              ]} />
            )}
          </Card>
          <Card title="Session trend">
            <div className="h-64"><ResponsiveContainer><LineChart data={data.trend.map((t) => ({ ...t, pass_pct: Number(t.pass_pct), avg_sgpa: Number(t.avg_sgpa) }))} margin={{ left: -20, right: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="code" fontSize={11} /><YAxis yAxisId="l" domain={[0, 100]} /><YAxis yAxisId="r" orientation="right" domain={[0, 10]} /><Tooltip /><Legend />
              <Line yAxisId="l" dataKey="pass_pct" name="Pass %" stroke="#10b981" strokeWidth={3} /><Line yAxisId="r" dataKey="avg_sgpa" name="Avg SGPA" stroke="#2453d6" strokeWidth={3} /></LineChart></ResponsiveContainer></div>
            <p className="mt-3 text-sm font-semibold">Toppers</p>
            <ol className="mt-1 space-y-1 text-sm">{data.toppers.map((t, i) => <li key={t.prn} className="flex justify-between"><span>{i + 1}. {t.full_name} <span className="mono text-xs text-slate-500">{t.prn}</span></span><b>{num(t.sgpa)}</b></li>)}</ol>
          </Card>
        </div>
      )}
    </>
  );
}
