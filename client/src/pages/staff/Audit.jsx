import { useState } from 'react';
import { ShieldCheck, ShieldX } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { Alert, Badge, Button, Card, DataTable, ErrorBox, Input, Loading, Modal, PageHeader, fmtDateTime, useAction } from '../../components/ui.jsx';

export default function Audit() {
  const [filter, setFilter] = useState({ entity: '', action: '' });
  const [applied, setApplied] = useState(filter);
  const q = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)).toString();
  const { data, error, loading } = useApi(`/audit?limit=200&${q}`);
  const [result, setResult] = useState(null);
  const [detail, setDetail] = useState(null);
  const [run, busy] = useAction();

  const verify = async () => setResult(await run(() => api('/audit/verify', { method: 'POST' })));
  return (
    <>
      <PageHeader title="Audit Ledger" subtitle="Append-only, SHA-256 hash-chained log of every change. Editing any past entry breaks the chain."
        actions={<Button icon={ShieldCheck} loading={busy} onClick={verify}>Verify entire chain</Button>} />
      {result && (result.ok
        ? <Alert tone="green" className="mb-4" title="Chain intact">{result.checked} entries verified in {result.ms} ms. Head hash <span className="mono break-all">{result.headHash}</span></Alert>
        : <Alert tone="red" className="mb-4" title="TAMPERING DETECTED"><ShieldX className="mr-1 inline h-4 w-4" />Entry #{result.brokenAtId}: {result.problem}. {result.checked} entries checked.</Alert>)}
      <Card bodyClass="p-0 sm:p-0" title={data ? `${data.total} entries` : 'Entries'}
        actions={<form className="flex w-full flex-wrap gap-2 sm:w-auto" onSubmit={(e) => { e.preventDefault(); setApplied(filter); }}>
          <Input placeholder="entity (e.g. component_marks)" value={filter.entity} onChange={(e) => setFilter({ ...filter, entity: e.target.value })} className="sm:w-48" />
          <Input placeholder="action contains…" value={filter.action} onChange={(e) => setFilter({ ...filter, action: e.target.value })} className="sm:w-40" />
          <Button type="submit" size="sm" variant="secondary">Filter</Button>
        </form>}>
        {loading ? <Loading /> : error ? <ErrorBox error={error} /> : (
          <DataTable rows={data.items} rowKey={(a) => a.id} onRowClick={setDetail} columns={[
            { key: 'id', label: '#', className: 'text-slate-400', mobile: 'hide' },
            { key: 'action', label: 'Action', mobile: 'title', render: (a) => <><Badge tone="blue">{a.action}</Badge><span className="ml-2 text-xs font-normal text-slate-400 md:hidden">#{a.id}</span></> },
            { key: 'ts', label: 'Time', mobile: 'subtitle', className: 'whitespace-nowrap text-xs', render: (a) => fmtDateTime(a.ts) },
            { key: 'actor', label: 'Actor', render: (a) => a.actor || <Badge tone="slate">{a.actor_role}</Badge> },
            { key: 'entity', label: 'Entity', className: 'text-xs', render: (a) => <><span className="font-medium">{a.entity}</span><br /><span className="mono break-all text-slate-500">{a.entity_id}</span></> },
            { key: 'hash', label: 'Hash', className: 'mono text-xs text-slate-500', render: (a) => `${a.hash.slice(0, 12)}…` },
          ]} />
        )}
      </Card>
      <Modal wide open={!!detail} onClose={() => setDetail(null)} title={detail && `Ledger entry #${detail.id}`}>
        {detail && (
          <div className="space-y-3 text-sm">
            <p><b>{detail.action}</b> on {detail.entity} <span className="mono">{detail.entity_id}</span> by {detail.actor || detail.actor_role} at {fmtDateTime(detail.ts)}{detail.ip ? ` from ${detail.ip}` : ''}</p>
            {detail.reason && <p>Reason: {detail.reason}</p>}
            <div className="grid gap-3 md:grid-cols-2">
              <div><p className="label">Before</p><pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{JSON.stringify(detail.before_data, null, 2)}</pre></div>
              <div><p className="label">After</p><pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{JSON.stringify(detail.after_data, null, 2)}</pre></div>
            </div>
            <p className="mono break-all text-xs text-slate-500">prev {detail.prev_hash}<br />hash {detail.hash}</p>
          </div>
        )}
      </Modal>
    </>
  );
}
