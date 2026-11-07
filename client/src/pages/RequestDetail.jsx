import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, CreditCard, Download, UserCog } from 'lucide-react';
import { api, openPdf, useApi } from '../api.js';
import { Alert, Badge, Button, Card, ErrorBox, Loading, Modal, PageHeader, Select, Timeline, fmtDateTime, label, money, num, useAction, useToast } from '../components/ui.jsx';
import { PaymentModal } from './student/Services.jsx';

export default function RequestDetail({ staff = false }) {
  const { id } = useParams();
  const { data: r, error, loading, reload } = useApi(staff ? `/staff/services/requests/${id}` : `/student/services/requests/${id}`);
  const examiners = useApi(staff ? '/admin/users?role=EXAMINER' : null);
  const [payment, setPayment] = useState(null);
  const [reassign, setReassign] = useState(null);
  const [run, busy] = useAction();
  const toast = useToast();
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  const back = staff ? '/staff/requests' : '/student/requests';
  return (
    <>
      <Link to={back} className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" />Back</Link>
      <PageHeader
        title={<span>Request <span className="mono">{r.request_no}</span></span>}
        subtitle={`${label(r.type)} · ${r.session_name}${staff ? ` · ${r.prn} ${r.full_name}` : ''}`}
        actions={<>
          <Badge>{r.state}</Badge>
          {!staff && r.state === 'PAYMENT_PENDING' && <Button icon={CreditCard} onClick={() => setPayment({ paymentId: r.payment_id, amount: r.amount, requestNo: r.request_no, requestId: r.id })}>Pay {money(r.amount)}</Button>}
          {!staff && r.state === 'PAYMENT_PENDING' && <Button variant="secondary" loading={busy} onClick={() => run(() => api(`/student/services/requests/${r.id}/cancel`, { method: 'POST' }), 'Request cancelled').then(reload)}>Cancel</Button>}
        </>}
      />
      {r.slaBreached && <Alert tone="red" className="mb-4" title="SLA breached">This request passed its expected completion date ({fmtDateTime(r.sla_due_at)}) and has been escalated.</Alert>}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {r.items.map((it) => {
            const ex = r.examiners?.find((e) => e.item_id === it.id);
            return (
              <Card key={it.id} title={`${it.code} · ${it.title}`} subtitle={`Answer book ${it.dummy_no || '—'}${it.questions?.length ? ` · questions ${it.questions.join(', ')}` : ''}`} actions={<Badge>{it.state}</Badge>}>
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div><p className="label">Original (ESE)</p><p className="text-lg font-bold">{num(it.original_marks, 1)}<span className="text-sm text-slate-400">/{num(it.max_marks, 0)}</span></p></div>
                  <div><p className="label">Final</p><p className="text-lg font-bold">{it.final_marks === null ? '—' : num(it.final_marks, 1)}</p></div>
                  <div><p className="label">Decision</p>{it.decision ? <Badge>{it.decision}</Badge> : <span className="text-slate-400">Pending</span>}</div>
                  <div><p className="label">Fee</p><p className="font-semibold">{money(it.fee)}{it.refund_eligible && <Badge tone="green" className="ml-1">refund</Badge>}</p></div>
                </div>
                {it.decision_note && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{it.decision_note}</p>}
                {it.reason && <p className="mt-2 text-xs text-slate-500">Student's reason: “{it.reason}”</p>}
                {staff && ex && (
                  <div className="mt-3 grid gap-2 rounded-lg border border-dashed border-slate-300 p-3 text-xs sm:grid-cols-2">
                    <p>Original examiner: <b>{ex.original_examiner}</b></p>
                    <p>Revaluer 1: <b>{ex.revaluer1 || '—'}</b> {it.reval1_marks !== null && `(${it.reval1_marks})`}</p>
                    {ex.revaluer2 && <p>Revaluer 2: <b>{ex.revaluer2}</b> {it.reval2_marks !== null && `(${it.reval2_marks})`}</p>}
                    {ex.revaluer3 && <p>Third/senior: <b>{ex.revaluer3}</b> {it.reval3_marks !== null && `(${it.reval3_marks})`}</p>}
                    {['ASSIGNED', 'THIRD_EXAMINER'].includes(it.state) && <Button size="sm" variant="secondary" icon={UserCog} onClick={() => setReassign({ itemId: it.id, examinerId: '' })}>Reassign</Button>}
                  </div>
                )}
                {!staff && r.type === 'PHOTOCOPY' && it.state === 'COPY_ISSUED' && (
                  <Button className="mt-3" size="sm" icon={Download} onClick={() => openPdf(`/student/services/items/${it.id}/copy.pdf`).catch((e) => toast(e.message, 'red'))}>Download scan copy</Button>
                )}
              </Card>
            );
          })}
        </div>
        <div className="space-y-5">
          <Card title="Status timeline" icon={Clock}>
            <Timeline items={r.events} />
          </Card>
          <Card title="Payment">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Amount</dt><dd className="font-semibold">{money(r.amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd><Badge>{r.payment_status}</Badge></dd></div>
              {r.paid_at && <div className="flex justify-between"><dt className="text-slate-500">Paid</dt><dd>{fmtDateTime(r.paid_at)} · {r.method}</dd></div>}
              <div className="flex justify-between"><dt className="text-slate-500">Expected by</dt><dd>{fmtDateTime(r.sla_due_at)}</dd></div>
              {r.refunds.map((f) => <div key={f.id} className="flex justify-between text-emerald-700"><dt>Refund</dt><dd>{money(f.amount)} · {f.status.toLowerCase()}</dd></div>)}
            </dl>
          </Card>
        </div>
      </div>
      <PaymentModal payment={payment} onClose={() => setPayment(null)} onPaid={() => { setPayment(null); reload(); }} />
      <Modal open={!!reassign} onClose={() => setReassign(null)} title="Reassign revaluation"
        footer={<Button loading={busy} disabled={!reassign?.examinerId} onClick={async () => { const ok = await run(() => api(`/staff/services/items/${reassign.itemId}/reassign`, { method: 'POST', body: { examinerId: Number(reassign.examinerId) } }), 'Reassigned'); if (ok) { setReassign(null); reload(); } }}>Reassign</Button>}>
        <Select value={reassign?.examinerId || ''} onChange={(e) => setReassign({ ...reassign, examinerId: e.target.value })}>
          <option value="">Choose examiner…</option>
          {(examiners.data || []).filter((u) => u.is_active).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
        </Select>
        <p className="mt-2 text-xs text-slate-500">The original examiner and examiners already involved with this script cannot be selected (checked by the server).</p>
      </Modal>
    </>
  );
}
