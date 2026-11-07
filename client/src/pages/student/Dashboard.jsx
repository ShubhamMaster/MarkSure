import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, Award, BookOpen, ClipboardList, Megaphone, TrendingUp } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi } from '../../api.js';
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, Stat, fmtDate, num } from '../../components/ui.jsx';

export default function StudentDashboard() {
  const { data, error, loading } = useApi('/student/dashboard');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const { profile, semesters, backlogs, risks, openRequests, notices, creditsEarned, cgpa } = data;
  const progress = Math.min(100, Math.round((creditsEarned / profile.total_credits) * 100));

  return (
    <>
      <PageHeader title={`Welcome, ${profile.full_name.split(' ')[0]}`} subtitle={`${profile.prn} · ${profile.programme} · Semester ${profile.current_semester}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="CGPA" value={num(cgpa)} icon={Award} hint={semesters.length ? `after ${semesters.length} semester(s)` : 'No results yet'} />
        <Stat label="Credits earned" value={creditsEarned} icon={BookOpen} tone="green" hint={`${progress}% of ${profile.total_credits} required`} />
        <Stat label="Backlogs" value={backlogs.length} icon={AlertTriangle} tone={backlogs.length ? 'red' : 'green'} hint={backlogs.length ? 'courses to clear' : 'all clear'} />
        <Stat label="Open requests" value={openRequests} icon={ClipboardList} tone="amber" hint="revaluation / scan copy" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="SGPA / CGPA trend" icon={TrendingUp} className="lg:col-span-2">
          {semesters.length ? (
            <div className="h-64">
              <ResponsiveContainer>
                <LineChart data={semesters.map((s) => ({ name: `Sem ${s.semester_no}`, SGPA: s.sgpa, CGPA: s.cgpa }))} margin={{ left: -20, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis domain={[0, 10]} fontSize={12} />
                  <Tooltip />
                  <Line type="monotone" dataKey="SGPA" stroke="#2453d6" strokeWidth={3} dot={{ r: 5 }} />
                  <Line type="monotone" dataKey="CGPA" stroke="#10b981" strokeWidth={2} strokeDasharray="5 4" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty title="No published results yet" />}
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Degree progress</span><span>{creditsEarned}/{profile.total_credits} credits</span></div>
            <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${progress}%` }} /></div>
          </div>
        </Card>

        <Card title="Early-warning alerts" icon={Activity} subtitle="Current semester, based on attendance & internals">
          {risks.length === 0 ? <Empty title="You are on track">No course currently shows an elevated risk.</Empty> : (
            <ul className="space-y-3">
              {risks.map((r) => (
                <li key={r.code} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{r.code} · {r.title}</p><Badge>{r.risk_band}</Badge></div>
                  <p className="mt-1 text-xs text-slate-600">Main factor: {r.factors[0]?.label} ({num(r.factors[0]?.value, 0)}%). Meet your mentor for support.</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="Backlog courses" icon={AlertTriangle} actions={<Link to="/student/results" className="text-sm font-medium text-brand-600">View results</Link>}>
          {backlogs.length === 0 ? <Empty title="No backlogs" /> : (
            <ul className="divide-y divide-slate-100">{backlogs.map((b) => <li key={b.code} className="flex justify-between py-2 text-sm"><span className="font-medium">{b.code} · {b.title}</span><span className="text-slate-500">{b.session_name}</span></li>)}</ul>
          )}
        </Card>
        <Card title="Notices" icon={Megaphone}>
          {notices.length === 0 ? <Empty title="No notices" /> : (
            <ul className="space-y-3">{notices.map((n) => <li key={n.id}><p className="text-sm font-semibold">{n.title}</p><p className="text-sm text-slate-600">{n.body}</p><p className="mt-0.5 text-xs text-slate-400">{fmtDate(n.created_at)}</p></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  );
}
