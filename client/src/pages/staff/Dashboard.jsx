import { Link } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, ClipboardList, FileCheck2, GraduationCap, IndianRupee, LifeBuoy, ShieldCheck, Users } from 'lucide-react';
import { useApi } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Card, ErrorBox, Loading, PageHeader, Stat, money } from '../../components/ui.jsx';

export default function StaffDashboard() {
  const { user } = useAuth();
  const { data: k, error, loading } = useApi('/dashboard/staff');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const isCoe = user.role === 'COE' || user.role === 'ADMIN';
  return (
    <>
      <PageHeader title={`Good day, ${user.fullName}`} subtitle="Examination & results command centre" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Students" value={k.students} icon={Users} />
        <Stat label="Marks sheets to approve" value={k.pendingSheets} icon={FileCheck2} tone={k.pendingSheets ? 'amber' : 'green'} />
        <Stat label="Open scrutiny flags" value={k.openFlags} icon={AlertTriangle} tone={k.openFlags ? 'amber' : 'green'} />
        <Stat label="Open service requests" value={k.openRequests} icon={ClipboardList} tone="brand" hint={`${k.slaBreached} past SLA`} />
        <Stat label="Open grievances" value={k.openGrievances} icon={LifeBuoy} tone={k.openGrievances ? 'red' : 'green'} />
        <Stat label="Valid signed documents" value={k.documents} icon={BadgeCheck} tone="green" hint={`${k.verifications} verifications`} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Exam sessions" icon={GraduationCap} className="lg:col-span-2" actions={isCoe && <Link className="text-sm font-medium text-brand-600" to="/staff/sessions">Manage</Link>}>
          <ul className="divide-y divide-slate-100">
            {k.sessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 py-3">
                <div><p className="font-medium">{s.name}</p><p className="mono text-xs text-slate-500">{s.code}</p></div>
                <div className="flex items-center gap-2"><Badge>{s.status}</Badge>{isCoe && <Link to={`/staff/sessions/${s.id}`} className="text-sm font-medium text-brand-600">Open</Link>}</div>
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-5">
          <Card title="Finance" icon={IndianRupee}>
            <p className="text-sm text-slate-500">Collections (service fees)</p><p className="text-2xl font-bold">{money(k.collections)}</p>
            <p className="mt-2 text-sm text-slate-500">Refunds issued</p><p className="text-lg font-semibold text-emerald-700">{money(k.refunds)}</p>
          </Card>
          <Card title="Integrity" icon={ShieldCheck}>
            <p className="text-sm text-slate-600"><b>{k.ledgerEntries}</b> hash-chained audit entries recorded.</p>
            {isCoe && <Link to="/staff/audit" className="mt-2 inline-block text-sm font-medium text-brand-600">Verify the ledger →</Link>}
          </Card>
        </div>
      </div>
    </>
  );
}
