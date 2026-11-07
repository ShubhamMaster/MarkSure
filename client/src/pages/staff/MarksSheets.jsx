import { Link } from 'react-router-dom';
import { FileCheck2 } from 'lucide-react';
import { useApi } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Card, Empty, ErrorBox, Loading, PageHeader, fmtDateTime } from '../../components/ui.jsx';

export default function MarksSheets() {
  const { user } = useAuth();
  const { data, error, loading } = useApi('/marks/sheets');
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const sessions = [...new Map(data.map((r) => [r.session_id, r])).values()];
  const subtitle = user.role === 'FACULTY' ? 'Enter internal / practical marks, then submit for HoD approval'
    : user.role === 'HOD' ? 'Approve or return marks submitted by faculty' : 'All marks sheets and their workflow state';

  return (
    <>
      <PageHeader title={user.role === 'HOD' ? 'Marks Approval' : 'Marks Sheets'} subtitle={subtitle} />
      {data.length === 0 && <Card><Empty icon={FileCheck2} title="No marks sheets">No open exam session has courses assigned to you.</Empty></Card>}
      {sessions.map((s) => {
        const rows = data.filter((r) => r.session_id === s.session_id);
        return (
          <Card key={s.session_id} className="mb-5" title={s.session_name} subtitle={`Session status: ${s.session_status.replace('_', ' ').toLowerCase()}`} bodyClass="p-0 sm:p-0">
            <ul className="divide-y divide-slate-100">
              {rows.map((r) => {
                const pct = r.students ? Math.round((r.entered / r.students) * 100) : 0;
                const q = new URLSearchParams({ sessionId: r.session_id, courseId: r.course_id, componentId: r.component_id }).toString();
                const action = user.role === 'FACULTY' && r.state === 'DRAFT' ? 'Enter marks' : (['HOD', 'COE'].includes(user.role) && r.state === 'SUBMITTED') ? 'Review & approve' : 'View';
                return (
                  <li key={`${r.course_id}-${r.component_id}`} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-semibold">{r.course_code} · {r.component_name} <span className="text-xs font-normal text-slate-500">(max {Number(r.max_marks)})</span></p>
                      <p className="truncate text-sm text-slate-600">{r.course_title} · {r.faculty || 'Unassigned'}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 w-32 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></div>
                        <span className="text-xs text-slate-500">{r.entered}/{r.students} entered</span>
                        {r.submitted_at && <span className="hidden text-xs text-slate-400 sm:inline">· submitted {fmtDateTime(r.submitted_at)}</span>}
                      </div>
                      {r.remarks && <p className="mt-1 text-xs text-amber-700">Remarks: {r.remarks}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge>{r.state}</Badge>
                      <Link to={`/staff/marks/entry?${q}`} className={action === 'View' ? 'rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50' : 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700'}>{action}</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </>
  );
}
