import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Button, Card, Field, Input, PageHeader, fmtDateTime, useAction } from '../components/ui.jsx';

export default function Profile() {
  const { user } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [run, busy] = useAction();
  const mismatch = form.confirm && form.confirm !== form.newPassword;

  const submit = async (e) => {
    e.preventDefault();
    if (mismatch) return;
    const ok = await run(() => api('/auth/change-password', { method: 'POST', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } }), 'Password changed');
    if (ok) setForm({ currentPassword: '', newPassword: '', confirm: '' });
  };

  const rows = [['Name', user.fullName], ['Username', user.username], ['Role', user.role], ['Email', user.email], ['PRN', user.prn], ['Programme', user.programme], ['Department', user.department], ['Last sign-in', fmtDateTime(user.lastLoginAt)]].filter(([, v]) => v);
  return (
    <>
      <PageHeader title="Profile & security" subtitle="Your account details and password" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Account">
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {rows.map(([k, v]) => <div key={k}><dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
        </Card>
        <Card title="Change password" icon={KeyRound}>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Current password"><Input type="password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} /></Field>
            <Field label="New password" hint="At least 8 characters with an uppercase letter and a digit"><Input type="password" required minLength={8} value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} /></Field>
            <Field label="Confirm new password" error={mismatch ? 'Passwords do not match' : ''}><Input type="password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} /></Field>
            <Button type="submit" loading={busy} disabled={mismatch}>Update password</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
