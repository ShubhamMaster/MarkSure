import { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { Badge, Button, Card, DataTable, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, fmtDateTime, useAction } from '../../components/ui.jsx';

export default function Users() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const params = new URLSearchParams(Object.entries({ q, role }).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useApi(`/admin/users?${params}`);
  const depts = useApi('/admin/departments');
  const [form, setForm] = useState(null);
  const [reset, setReset] = useState(null);
  const [run, busy] = useAction();

  const create = async () => {
    const ok = await run(() => api('/admin/users', { method: 'POST', body: { ...form, departmentId: form.departmentId ? Number(form.departmentId) : null } }), 'User created');
    if (ok) { setForm(null); reload(); }
  };
  const toggle = (u) => run(() => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { isActive: !u.is_active } }), u.is_active ? 'User deactivated' : 'User activated').then(reload);
  const doReset = async () => { const ok = await run(() => api(`/admin/users/${reset.id}`, { method: 'PATCH', body: { resetPassword: reset.password } }), 'Password reset'); if (ok) setReset(null); };

  return (
    <>
      <PageHeader title="Users" subtitle="Staff and student accounts with role-based access"
        actions={<Button icon={Plus} onClick={() => setForm({ username: '', fullName: '', email: '', role: 'FACULTY', departmentId: '', password: '' })}>New staff user</Button>} />
      <Card bodyClass="p-0 sm:p-0" actions={<div className="flex w-full flex-wrap gap-2 sm:w-auto">
        <div className="relative w-full sm:w-52"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" /><Input className="pl-8" placeholder="Search name / username" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={role} onChange={(e) => setRole(e.target.value)} className="w-full sm:w-auto"><option value="">All roles</option>{['ADMIN', 'COE', 'HOD', 'FACULTY', 'EXAMINER', 'STUDENT'].map((r) => <option key={r}>{r}</option>)}</Select>
      </div>} title="Accounts">
        {loading ? <Loading /> : error ? <ErrorBox error={error} /> : (
          <DataTable rows={data} rowKey={(u) => u.id} columns={[
            { key: 'full_name', label: 'Name', mobile: 'title' },
            { key: 'username', label: 'Username', mobile: 'subtitle', render: (u) => <span className="mono text-xs">{u.username}</span> },
            { key: 'role', label: 'Role', render: (u) => <Badge tone="blue">{u.role}</Badge> },
            { key: 'department', label: 'Department', render: (u) => u.department || '—' },
            { key: 'last_login_at', label: 'Last login', render: (u) => <span className="text-xs">{fmtDateTime(u.last_login_at)}</span> },
            { key: 'status', label: 'Status', mobile: 'badge', render: (u) => <Badge tone={u.is_active ? 'green' : 'slate'}>{u.is_active ? 'Active' : 'Disabled'}</Badge> },
            { key: 'actions', label: 'Actions', className: 'whitespace-nowrap text-right', render: (u) => (
              <div className="flex flex-wrap gap-1 md:justify-end">
                <Button size="sm" variant="secondary" onClick={() => setReset({ id: u.id, username: u.username, password: '' })}>Reset password</Button>
                <Button size="sm" variant="secondary" onClick={() => toggle(u)}>{u.is_active ? 'Disable' : 'Enable'}</Button>
              </div>
            ) },
          ]} />
        )}
      </Card>
      <Modal open={!!form} onClose={() => setForm(null)} title="New staff user" footer={<Button loading={busy} onClick={create}>Create</Button>}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Username"><Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
            <Field label="Full name"><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Role"><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{['FACULTY', 'HOD', 'EXAMINER', 'COE', 'ADMIN'].map((r) => <option key={r}>{r}</option>)}</Select></Field>
            <Field label="Department"><Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}><option value="">—</option>{(depts.data || []).map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}</Select></Field>
            <Field label="Initial password" hint="Min 8 characters"><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
      <Modal open={!!reset} onClose={() => setReset(null)} title={`Reset password · ${reset?.username}`} footer={<Button loading={busy} onClick={doReset}>Reset</Button>}>
        <Field label="New password" hint="Min 8 characters. Also clears any login lock."><Input type="password" value={reset?.password || ''} onChange={(e) => setReset({ ...reset, password: e.target.value })} /></Field>
      </Modal>
    </>
  );
}
