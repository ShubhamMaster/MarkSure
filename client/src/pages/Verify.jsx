import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertOctagon, BadgeCheck, FileWarning, Search, ShieldAlert } from 'lucide-react';
import { api } from '../api.js';
import { Logo } from '../components/Layout.jsx';
import { Alert, Badge, Button, Card, fmtDateTime, Input, Spinner, num } from '../components/ui.jsx';

const META = {
  VALID: { icon: BadgeCheck, tone: 'border-emerald-300 bg-emerald-50 text-emerald-800', title: 'Authentic and current', text: 'This document was issued by the university, its contents are unchanged and it is the latest version.' },
  SUPERSEDED: { icon: FileWarning, tone: 'border-amber-300 bg-amber-50 text-amber-900', title: 'Genuine but SUPERSEDED', text: 'This document was genuinely issued but a newer version exists (for example after revaluation). Ask the candidate for the latest version.' },
  REVOKED: { icon: AlertOctagon, tone: 'border-rose-300 bg-rose-50 text-rose-800', title: 'Revoked', text: 'The university has revoked this document.' },
  TAMPERED: { icon: ShieldAlert, tone: 'border-rose-300 bg-rose-50 text-rose-800', title: 'Integrity check FAILED', text: 'The stored record does not match its digital signature or live result data. Treat this document as not genuine and contact the university.' },
  NOT_FOUND: { icon: AlertOctagon, tone: 'border-rose-300 bg-rose-50 text-rose-800', title: 'No such document', text: 'No document with this number was issued by the university.' },
};

const Check = ({ ok, label }) => (
  <li className="flex items-center justify-between gap-2 py-1.5 text-sm">
    <span>{label}</span>
    {ok === null || ok === undefined ? <Badge tone="slate">Not applicable</Badge> : ok ? <Badge tone="green">Passed</Badge> : <Badge tone="red">Failed</Badge>}
  </li>
);

export default function Verify() {
  const { docNo } = useParams();
  const nav = useNavigate();
  const [input, setInput] = useState(docNo || '');
  const [state, setState] = useState({ loading: false, data: null, error: null });

  useEffect(() => {
    if (!docNo) return;
    setInput(docNo);
    setState({ loading: true, data: null, error: null });
    api(`/verify/${encodeURIComponent(docNo)}`).then((data) => setState({ loading: false, data, error: null })).catch((error) => setState({ loading: false, data: null, error }));
  }, [docNo]);

  const d = state.data;
  const m = d && META[d.status];
  return (
    <div className="min-h-full bg-gradient-to-b from-brand-50 to-slate-50">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5">
        <Link to="/"><Logo /></Link>
        <Link to="/login" className="text-sm font-medium text-brand-700 hover:underline">Sign in</Link>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Verify a grade card</h1>
        <p className="mt-2 text-sm text-slate-600">Scan the QR code printed on the document, or enter its document number. Verification is free, instant and logged for the student.</p>
        <form onSubmit={(e) => { e.preventDefault(); if (input.trim()) nav(`/verify/${input.trim().toUpperCase()}`); }} className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. MS-NOV2025-1A2B3C4D" className="mono uppercase" />
          <Button type="submit" icon={Search}>Verify</Button>
        </form>

        {state.loading && <div className="mt-8 flex justify-center"><Spinner /></div>}
        {state.error && <Alert tone="red" className="mt-6">{state.error.message}</Alert>}
        {d && m && (
          <div className="mt-6 space-y-4">
            <div className={`flex gap-4 rounded-xl border-2 p-5 ${m.tone}`}>
              <m.icon className="h-10 w-10 shrink-0" />
              <div>
                <p className="text-lg font-bold">{m.title}</p>
                <p className="mt-1 text-sm">{m.text}</p>
                {d.latest && <p className="mt-2 text-sm">Latest version: <Link className="mono font-semibold underline" to={`/verify/${d.latest.doc_no}`}>{d.latest.doc_no}</Link> (v{d.latest.version}, {fmtDateTime(d.latest.issued_at)})</p>}
              </div>
            </div>
            {d.holder && (
              <div className="grid gap-4 md:grid-cols-5">
                <Card title="Document details" className="md:col-span-3">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    {[['Name', d.holder.name], ['PRN', d.holder.prn], ['Programme', d.holder.programme], ['Semester', d.holder.semester], ['Session', d.holder.session],
                      ['SGPA', num(d.holder.sgpa)], ['CGPA', num(d.holder.cgpa)], ['Result', d.holder.result], ['Class', d.holder.classAward || '—'], ['Credits earned', d.holder.creditsEarned],
                      ['Document no.', d.docNo], ['Version', `v${d.version}`], ['Issued', fmtDateTime(d.issuedAt)]].map(([k, v]) => (
                      <div key={k}><dt className="text-xs uppercase tracking-wide text-slate-500">{k}</dt><dd className="font-medium text-slate-900">{v ?? '—'}</dd></div>
                    ))}
                  </dl>
                </Card>
                <Card title="Cryptographic checks" className="md:col-span-2">
                  <ul className="divide-y divide-slate-100">
                    <Check ok={d.checks.hashValid} label="Content hash (SHA-256)" />
                    <Check ok={d.checks.signatureValid} label="University signature" />
                    <Check ok={d.checks.liveDataMatch} label="Matches live result record" />
                  </ul>
                  <p className="mt-3 text-xs text-slate-500">{d.checks.algorithm} · key {d.checks.keyId}</p>
                </Card>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
