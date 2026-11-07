import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Lock, QrCode, Scale, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { Logo } from '../components/Layout.jsx';
import { Alert, Button, Field, Input } from '../components/ui.jsx';

// Demo accounts created by the seed (see README "Demo accounts"). Remove this list for a real deployment.
const DEMO = [
  ['Student', '2025CSE003', 'Student@123'], ['CoE', 'coe', 'Coe@1234'], ['Faculty', 'faculty1', 'Faculty@123'],
  ['HoD', 'hod.cse', 'Hod@1234'], ['Examiner', 'examiner1', 'Examiner@123'], ['Admin', 'admin', 'Admin@123'],
];

export default function Login() {
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState(params.get('expired') ? 'Your session expired. Please sign in again.' : '');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(form.username.trim(), form.password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 p-12 text-white lg:flex lg:flex-col">
        <Logo light />
        <div className="my-auto max-w-lg">
          <h1 className="text-4xl font-extrabold leading-tight">Every mark.<br />Verified.</h1>
          <p className="mt-4 text-brand-100">Management of Academic Results with Knowledge-based Scrutiny, Unified Revaluation &amp; E-verification.</p>
          <ul className="mt-8 space-y-4 text-sm">
            {[
              [Scale, 'Online scan copy, re-totalling and question-level revaluation with a live status timeline'],
              [ShieldCheck, 'Tamper-evident audit ledger: every mark change is hash-chained'],
              [QrCode, 'Digitally signed grade cards anyone can verify by QR code'],
              [CheckCircle2, 'Rule-driven processing with statistical checks before publication'],
            ].map(([Icon, t]) => (
              <li key={t} className="flex gap-3"><Icon className="h-5 w-5 shrink-0 text-brand-100" /><span>{t}</span></li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-brand-100/80">University Result Portal</p>
      </div>

      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h2 className="text-2xl font-bold text-slate-900">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Students use their PRN. Staff use their username.</p>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {error && <Alert tone="red">{error}</Alert>}
            <Field label="PRN / Username">
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input autoFocus autoComplete="username" className="pl-9" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
              </div>
            </Field>
            <Field label="Password">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input type="password" autoComplete="current-password" className="pl-9" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
              </div>
            </Field>
            <Button type="submit" loading={busy} className="w-full">Sign in</Button>
          </form>

          <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Demo accounts (seed data)</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {DEMO.map(([role, u, p]) => (
                <button key={u} type="button" onClick={() => setForm({ username: u, password: p })} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-500 hover:text-brand-700">
                  {role}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">
            Employer or university? <Link to="/verify" className="font-semibold text-brand-600 hover:underline">Verify a marksheet</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
