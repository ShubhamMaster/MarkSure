import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, FileSearch, Calculator, RefreshCcw, ListChecks, Smartphone, Landmark } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { Alert, Badge, Button, Card, Empty, ErrorBox, GradeBadge, Input, Loading, Modal, PageHeader, cx, fmtDate, money, useAction } from '../../components/ui.jsx';

const TYPES = [
  { type: 'PHOTOCOPY', title: 'Scan copy of answer book', icon: FileSearch, text: 'Get the evaluated answer book with question-wise marks. Issued instantly after payment.' },
  { type: 'RETOTAL', title: 'Re-totalling / verification', icon: Calculator, text: 'Checks totalling and unassessed questions. Resolved automatically for on-screen marked scripts.' },
  { type: 'REVALUATION', title: 'Full revaluation', icon: RefreshCcw, text: 'An independent examiner re-evaluates the entire answer book (blind to original marks).' },
  { type: 'QUESTION_REVAL', title: 'Question-level revaluation', icon: ListChecks, text: 'Pick only the questions you dispute. Cheaper and faster than full revaluation.' },
];

export function PaymentModal({ payment, onClose, onPaid }) {
  const [method, setMethod] = useState('UPI');
  const [run, busy] = useAction();
  if (!payment) return null;
  const pay = async () => {
    const ok = await run(() => api(`/student/payments/${payment.paymentId}/pay`, { method: 'POST', body: { method } }), 'Payment successful — your request is being processed');
    if (ok) onPaid(ok);
  };
  return (
    <Modal open onClose={onClose} title="Complete payment" footer={<><Button variant="secondary" onClick={onClose}>Pay later</Button><Button icon={CreditCard} loading={busy} onClick={pay}>Pay {money(payment.amount)}</Button></>}>
      <Alert tone="amber" className="mb-4">Test mode: this is a simulated payment gateway — no real money is charged.</Alert>
      <p className="text-sm text-slate-600">Request <b className="mono">{payment.requestNo}</b></p>
      <p className="mt-1 text-3xl font-bold">{money(payment.amount)}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[['UPI', Smartphone], ['CARD', CreditCard], ['NETBANKING', Landmark]].map(([m, Icon]) => (
          <button key={m} type="button" onClick={() => setMethod(m)} className={cx('flex flex-col items-center gap-1 rounded-lg border p-3 text-xs font-semibold', method === m ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600')}>
            <Icon className="h-5 w-5" />{m === 'NETBANKING' ? 'Net banking' : m}
          </button>
        ))}
      </div>
    </Modal>
  );
}

export default function StudentServices() {
  const { data, error, loading, reload } = useApi('/student/services/catalogue');
  const [sessionIdx, setSessionIdx] = useState(0);
  const [type, setType] = useState('PHOTOCOPY');
  const [selected, setSelected] = useState({}); // enrolmentId -> { questions:Set, reason }
  const [payment, setPayment] = useState(null);
  const [run, busy] = useAction();
  const nav = useNavigate();

  const session = data?.[sessionIdx];
  const fees = session?.fees || {};
  const total = useMemo(() => Object.entries(selected).reduce((s, [, v]) => s + (type === 'QUESTION_REVAL' ? v.questions.size * fees.QUESTION_REVAL_PER_QUESTION : fees[type] || 0), 0), [selected, type, fees]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  if (!data.length) return <><PageHeader title="Post-Result Services" /><Card><Empty title="No published results yet">Services open after your results are declared.</Empty></Card></>;

  const toggle = (c) => setSelected((s) => {
    const n = { ...s };
    if (n[c.enrolmentId]) delete n[c.enrolmentId];
    else n[c.enrolmentId] = { questions: new Set(), reason: '' };
    return n;
  });
  const toggleQ = (id, q) => setSelected((s) => {
    const qs = new Set(s[id].questions);
    if (qs.has(q)) qs.delete(q); else qs.add(q);
    return { ...s, [id]: { ...s[id], questions: qs } };
  });
  const submit = async () => {
    const items = Object.entries(selected).map(([id, v]) => ({ enrolmentId: Number(id), questions: [...v.questions], reason: v.reason || undefined }));
    const out = await run(() => api('/student/services/requests', { method: 'POST', body: { sessionId: session.session.id, type, items } }));
    if (out) setPayment(out);
  };
  const w = session.session.windows;

  return (
    <>
      <PageHeader title="Post-Result Services" subtitle="Scan copy · re-totalling · revaluation · question-level revaluation" />
      {data.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {data.map((s, i) => <Button key={s.session.id} size="sm" variant={i === sessionIdx ? 'primary' : 'secondary'} onClick={() => { setSessionIdx(i); setSelected({}); }}>{s.session.name}</Button>)}
        </div>
      )}
      <Alert tone="blue" className="mb-4" title={session.session.name}>
        Scan copy & re-totalling window closes <b>{fmtDate(w.photocopy)}</b>. Revaluation window closes <b>{fmtDate(w.revaluation)}</b>.
        {session.requiresPhotocopyFirst && ' A scan copy is required before applying for revaluation.'}
      </Alert>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TYPES.map((t) => (
          <button key={t.type} type="button" onClick={() => { setType(t.type); setSelected({}); }}
            className={cx('rounded-xl border-2 bg-white p-4 text-left shadow-sm transition', type === t.type ? 'border-brand-500 ring-4 ring-brand-100' : 'border-transparent hover:border-slate-300')}>
            <div className="flex items-center justify-between"><t.icon className="h-6 w-6 text-brand-600" /><span className="text-sm font-bold text-slate-900">{t.type === 'QUESTION_REVAL' ? `${money(fees.QUESTION_REVAL_PER_QUESTION)}/question` : money(fees[t.type])}</span></div>
            <p className="mt-3 font-semibold">{t.title}</p>
            <p className="mt-1 text-xs text-slate-600">{t.text}</p>
          </button>
        ))}
      </div>

      <Card className="mt-5" title="Select courses" subtitle="Only courses with an evaluated answer book are eligible">
        <ul className="space-y-3">
          {session.courses.map((c) => {
            const el = c.eligibility[type];
            const sel = selected[c.enrolmentId];
            return (
              <li key={c.enrolmentId} className={cx('rounded-lg border p-3', sel ? 'border-brand-400 bg-brand-50/40' : 'border-slate-200', !el.eligible && 'opacity-70')}>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-600" disabled={!el.eligible} checked={!!sel} onChange={() => toggle(c)} />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{c.code}</span><span className="text-sm text-slate-600">{c.title}</span><GradeBadge grade={c.grade} />
                      {c.eseMarks !== null && <span className="text-xs text-slate-500">ESE {c.eseMarks}/{c.eseMax}</span>}
                    </div>
                    {!el.eligible && <p className="mt-1 text-xs text-slate-500">{el.reason}</p>}
                    {c.existing.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{c.existing.map((x) => <Badge key={x.requestNo + x.type} tone="violet">{x.type.replace('_', ' ').toLowerCase()} · {x.state.toLowerCase()}</Badge>)}</div>}
                  </div>
                </label>
                {sel && type === 'QUESTION_REVAL' && (
                  <div className="mt-3 border-t border-slate-200 pt-3 sm:ml-7">
                    <p className="label">Questions to re-evaluate</p>
                    <div className="flex flex-wrap gap-2">
                      {c.questions.map((q) => (
                        <button key={q.q} type="button" onClick={() => toggleQ(c.enrolmentId, q.q)} className={cx('rounded-md border px-3 py-1 text-sm font-medium', sel.questions.has(q.q) ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white')}>{q.q} <span className="text-xs opacity-75">/{q.max}</span></button>
                      ))}
                    </div>
                  </div>
                )}
                {sel && ['REVALUATION', 'QUESTION_REVAL'].includes(type) && (
                  <div className="mt-3 sm:ml-7">
                    <Input placeholder="Optional: why do you think this needs re-checking? (max 300 characters)" maxLength={300} value={sel.reason} onChange={(e) => setSelected((s) => ({ ...s, [c.enrolmentId]: { ...s[c.enrolmentId], reason: e.target.value } }))} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {['REVALUATION', 'QUESTION_REVAL'].includes(type) && <Alert tone="amber" className="mt-4">Marks may increase or decrease after revaluation as per university policy. Small changes below the policy threshold do not alter the original marks.</Alert>}
        <div className="sticky bottom-0 mt-4 flex flex-col gap-3 border-t border-slate-100 bg-white pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">Total payable: <span className="text-xl font-bold">{money(total)}</span></p>
          <Button icon={CreditCard} loading={busy} disabled={!Object.keys(selected).length || (type === 'QUESTION_REVAL' && Object.values(selected).some((v) => !v.questions.size))} onClick={submit}>Apply & pay</Button>
        </div>
      </Card>
      <PaymentModal payment={payment} onClose={() => { setPayment(null); nav('/student/requests'); }} onPaid={() => { const id = payment.requestId; setPayment(null); reload(); nav(`/student/services/${id}`); }} />
    </>
  );
}
