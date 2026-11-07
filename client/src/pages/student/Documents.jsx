import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, FileBadge2 } from 'lucide-react';
import { api, openPdf, useApi } from '../../api.js';
import { Badge, Button, Card, Empty, ErrorBox, Loading, Modal, PageHeader, fmtDateTime, useToast } from '../../components/ui.jsx';

export default function StudentDocuments() {
  const { data, error, loading } = useApi('/student/documents');
  const [logs, setLogs] = useState(null);
  const toast = useToast();
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const showLogs = async (docNo) => setLogs({ docNo, items: await api(`/student/documents/${docNo}/verifications`) });
  return (
    <>
      <PageHeader title="Documents" subtitle="Every version of your grade cards. Superseded versions remain verifiable but are flagged as replaced." />
      <Card bodyClass="p-0 sm:p-0">
        {data.length === 0 ? <Empty icon={FileBadge2} title="No documents issued yet" /> : (
          <ul className="divide-y divide-slate-100">
            {data.map((d) => (
              <li key={d.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold">Semester grade card · {d.session_name} <span className="text-sm font-normal text-slate-500">v{d.version}</span></p>
                  <p className="mono truncate text-xs text-slate-500">{d.doc_no} · SHA-256 {d.doc_hash.slice(0, 16)}…</p>
                  <p className="text-xs text-slate-500">Issued {fmtDateTime(d.issued_at)} · verified {d.verifications} time(s)</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{d.status}</Badge>
                  <Button size="sm" variant="secondary" icon={Eye} onClick={() => showLogs(d.doc_no).catch((e) => toast(e.message, 'red'))}>Who verified</Button>
                  <Link to={`/verify/${d.doc_no}`} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50">Verify page</Link>
                  <Button size="sm" icon={Download} onClick={() => openPdf(`/documents/${d.doc_no}.pdf`).catch((e) => toast(e.message, 'red'))}>PDF</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Modal open={!!logs} onClose={() => setLogs(null)} title={`Verification log · ${logs?.docNo}`}>
        {logs?.items.length === 0 ? <p className="text-sm text-slate-500">Nobody has verified this document yet.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {logs?.items.map((l, i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{fmtDateTime(l.created_at)}<br /><span className="text-xs text-slate-500">{l.ip}</span></span><Badge>{l.result}</Badge></li>)}
          </ul>
        )}
      </Modal>
    </>
  );
}
