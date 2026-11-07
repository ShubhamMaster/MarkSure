import { Link } from 'react-router-dom';
import { ClipboardList, Plus } from 'lucide-react';
import { useApi } from '../../api.js';
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, fmtDate, label, money } from '../../components/ui.jsx';

export default function StudentRequests() {
  const { data, error, loading } = useApi('/student/services/requests');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <>
      <PageHeader title="My Requests" subtitle="Track scan-copy, re-totalling and revaluation applications"
        actions={<Link to="/student/services" className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white"><Plus className="h-4 w-4" />New request</Link>} />
      <Card bodyClass="p-0 sm:p-0">
        {data.length === 0 ? <Empty icon={ClipboardList} title="No requests yet" /> : (
          <ul className="divide-y divide-slate-100">
            {data.map((r) => (
              <li key={r.id}>
                <Link to={`/student/services/${r.id}`} className="flex flex-col gap-2 p-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold"><span className="mono">{r.request_no}</span> · {label(r.type)}</p>
                    <p className="text-sm text-slate-600">{r.courses} · {r.session_name}</p>
                    <p className="text-xs text-slate-500">Applied {fmtDate(r.created_at)}{r.state !== 'COMPLETED' && r.sla_due_at ? ` · expected by ${fmtDate(r.sla_due_at)}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-3"><span className="text-sm font-semibold">{money(r.amount)}</span><Badge>{r.state}</Badge></div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
