import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Scale } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi } from '../../api.js';
import { Badge, Card, DataTable, Empty, ErrorBox, Loading, PageHeader, Select, fmtDate, label, money, num } from '../../components/ui.jsx';

export default function StaffRequests() {
  const [filter, setFilter] = useState({ state: '', type: '' });
  const q = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
  const { data, error, loading } = useApi(`/staff/services/requests?${q}`);
  const stats = useApi('/staff/services/stats');
  const nav = useNavigate();
  return (
    <>
      <PageHeader title="Revaluation Desk" subtitle="All post-result service requests with SLA tracking"
        actions={<>
          <Select value={filter.type} onChange={(e) => setFilter({ ...filter, type: e.target.value })} className="w-full sm:w-auto"><option value="">All types</option>{['PHOTOCOPY', 'RETOTAL', 'REVALUATION', 'QUESTION_REVAL'].map((t) => <option key={t} value={t}>{label(t)}</option>)}</Select>
          <Select value={filter.state} onChange={(e) => setFilter({ ...filter, state: e.target.value })} className="w-full sm:w-auto"><option value="">All states</option>{['PAYMENT_PENDING', 'SUBMITTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((t) => <option key={t} value={t}>{label(t)}</option>)}</Select>
        </>} />
      {stats.data && stats.data.byType.length > 0 && (
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          <Card title="By service type" bodyClass="p-0 sm:p-0">
            <DataTable rows={stats.data.byType} rowKey={(t) => t.type} columns={[
              { key: 'type', label: 'Type', render: (t) => label(t.type), mobile: 'title' },
              { key: 'requests', label: 'Requests' }, { key: 'items', label: 'Items' }, { key: 'changed', label: 'Changed' },
              { key: 'avg_days', label: 'Avg days', render: (t) => num(t.avg_days, 2) }, { key: 'sla_breached', label: 'SLA breached' },
            ]} />
          </Card>
          <Card title="Revaluation outcome by original examiner" subtitle="High change rates trigger examiner quality review">
            {stats.data.byExaminer.length === 0 ? <Empty title="No decided revaluations yet" /> : (
              <div className="h-48"><ResponsiveContainer><BarChart data={stats.data.byExaminer} margin={{ left: -20 }}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="examiner" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Legend />
                <Bar dataKey="revalued" fill="#94a3b8" /><Bar dataKey="changed" fill="#e11d48" /></BarChart></ResponsiveContainer></div>
            )}
          </Card>
        </div>
      )}
      <Card bodyClass="p-0 sm:p-0">
        {loading ? <Loading /> : error ? <ErrorBox error={error} /> : data.length === 0 ? <Empty icon={Scale} title="No requests" /> : (
          <DataTable rows={data} rowKey={(r) => r.id} onRowClick={(r) => nav(`/staff/requests/${r.id}`)} columns={[
            { key: 'request_no', label: 'Request', mobile: 'title', render: (r) => <><Link className="mono font-semibold text-brand-700 hover:underline" to={`/staff/requests/${r.id}`}>{r.request_no}</Link><div className="text-xs font-normal text-slate-500">{fmtDate(r.created_at)}</div></> },
            { key: 'student', label: 'Student', mobile: 'subtitle', render: (r) => <><span className="mono text-xs">{r.prn}</span> {r.full_name}</> },
            { key: 'type', label: 'Type', render: (r) => label(r.type) },
            { key: 'courses', label: 'Courses' },
            { key: 'amount', label: 'Amount', render: (r) => money(r.amount) },
            { key: 'due', label: 'Due', render: (r) => <span className={r.sla_breached ? 'font-semibold text-rose-600' : ''}>{fmtDate(r.sla_due_at)}{r.sla_breached && ' ⚠'}</span> },
            { key: 'state', label: 'State', mobile: 'badge', render: (r) => <Badge>{r.state}</Badge> },
          ]} />
        )}
      </Card>
    </>
  );
}
