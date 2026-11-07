import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';

export const cx = (...c) => c.filter(Boolean).join(' ');

// ------------------------------------------------------------------ formatting
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const num = (n, d = 2) => (n === null || n === undefined || n === '' ? '—' : Number(n).toFixed(d));
export const label = (s) => (s ? String(s).replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : '—');

// ------------------------------------------------------------------ buttons & inputs
const BTN = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
  secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 shadow-sm',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
  ghost: 'text-slate-600 hover:bg-slate-100',
};
export function Button({ variant = 'primary', size = 'md', loading = false, className, children, icon: Icon, ...props }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-60',
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm',
        BTN[variant], className,
      )}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

export const Field = ({ label: l, hint, error, children, className }) => (
  <label className={cx('block', className)}>
    {l && <span className="label">{l}</span>}
    {children}
    {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
  </label>
);
export const Input = (p) => <input {...p} className={cx('input', p.className)} />;
export const Select = ({ children, ...p }) => <select {...p} className={cx('input', p.className)}>{children}</select>;
export const Textarea = (p) => <textarea rows={4} {...p} className={cx('input', p.className)} />;

// ------------------------------------------------------------------ layout bits
export function Card({ title, subtitle, actions, children, className, bodyClass, icon: Icon }) {
  return (
    <section className={cx('min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            {Icon && <Icon className="h-4 w-4 text-brand-600" />}
            <div>
              <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cx('p-4 sm:p-5', bodyClass)}>{children}</div>
    </section>
  );
}

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export function Stat({ label: l, value, hint, icon: Icon, tone = 'brand' }) {
  const tones = { brand: 'bg-brand-50 text-brand-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', red: 'bg-rose-50 text-rose-700', slate: 'bg-slate-100 text-slate-700' };
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">{l}</p>
        {Icon && <span className={cx('hidden shrink-0 rounded-lg p-1.5 sm:inline-flex', tones[tone])}><Icon className="h-4 w-4" /></span>}
      </div>
      <p className="mt-2 truncate text-xl font-bold text-slate-900 sm:text-2xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const TONE = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  red: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  slate: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};
const STATUS_TONE = {
  PASS: 'green', PUBLISHED: 'green', VALID: 'green', LOCKED: 'green', COMPLETED: 'green', SUCCESS: 'green', DECIDED: 'green', COPY_ISSUED: 'green',
  RESOLVED: 'green', ACTIVE: 'green', LOW: 'green', INCREASED: 'green', O: 'green', 'A+': 'green', A: 'green', CLOSED: 'slate',
  ATKT: 'amber', SUBMITTED: 'amber', IN_PROGRESS: 'amber', PAYMENT_PENDING: 'amber', PENDING: 'amber', ASSIGNED: 'amber', MEDIUM: 'amber',
  WARNING: 'amber', THIRD_EXAMINER: 'violet', OPEN: 'amber', PROCESSED: 'violet', APPROVED: 'blue', MARKS_ENTRY: 'blue',
  FAIL: 'red', F: 'red', Ab: 'red', AB: 'red', BLOCKER: 'red', SUPERSEDED: 'red', REVOKED: 'red', TAMPERED: 'red', HIGH: 'red', CANCELLED: 'slate',
  FAILED: 'red', DECREASED: 'red', NOT_FOUND: 'red', ABSENT: 'red',
  DRAFT: 'slate', RESERVED: 'slate', RLE: 'slate', INFO: 'blue', NO_CHANGE: 'slate', RETIRED: 'slate', SETUP: 'slate',
};
export function Badge({ children, tone, className }) {
  const t = tone || STATUS_TONE[children] || 'slate';
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', TONE[t], className)}>{typeof children === 'string' ? label(children) : children}</span>;
}
export const GradeBadge = ({ grade }) => <Badge tone={STATUS_TONE[grade] || (grade ? 'blue' : 'slate')}>{grade ? <span className="font-bold">{grade}</span> : 'RR'}</Badge>;

export const Spinner = ({ className }) => <Loader2 className={cx('h-5 w-5 animate-spin text-brand-600', className)} />;
export const Loading = ({ text = 'Loading…' }) => (
  <div className="flex items-center justify-center gap-3 py-16 text-sm text-slate-500"><Spinner />{text}</div>
);
export const Empty = ({ icon: Icon = Info, title, children }) => (
  <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
    <span className="rounded-full bg-slate-100 p-3"><Icon className="h-6 w-6 text-slate-400" /></span>
    <p className="font-medium text-slate-700">{title}</p>
    {children && <div className="max-w-md text-sm text-slate-500">{children}</div>}
  </div>
);

export function Alert({ tone = 'blue', title, children, className }) {
  const Icon = { red: XCircle, amber: AlertTriangle, green: CheckCircle2, blue: Info }[tone] || Info;
  const cls = { red: 'border-rose-200 bg-rose-50 text-rose-800', amber: 'border-amber-200 bg-amber-50 text-amber-900', green: 'border-emerald-200 bg-emerald-50 text-emerald-800', blue: 'border-sky-200 bg-sky-50 text-sky-900' }[tone];
  return (
    <div className={cx('flex gap-3 rounded-lg border p-3 text-sm', cls, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>{title && <p className="font-semibold">{title}</p>}{children}</div>
    </div>
  );
}
export const ErrorBox = ({ error }) => (error ? <Alert tone="red" title="Something went wrong">{error.message || String(error)}</Alert> : null);

export function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}
        className={cx('max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-3">
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
      {tabs.map((t) => (
        <button
          key={t.value} type="button" onClick={() => onChange(t.value)}
          className={cx('whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition', value === t.value ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900')}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Vertical status timeline used for requests, workflows, etc. */
export function Timeline({ items }) {
  return (
    <ol className="relative ml-2 border-l-2 border-slate-200">
      {items.map((it, i) => (
        <li key={i} className="mb-5 ml-5 last:mb-0">
          <span className={cx('absolute -left-[9px] mt-1 h-4 w-4 rounded-full border-2 border-white', i === items.length - 1 ? 'bg-brand-600 ring-4 ring-brand-100' : 'bg-emerald-500')} />
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{it.state}</Badge>
            <time className="text-xs text-slate-500">{fmtDateTime(it.created_at)}</time>
          </div>
          {it.note && <p className="mt-1 text-sm text-slate-700">{it.note}</p>}
        </li>
      ))}
    </ol>
  );
}

// ------------------------------------------------------------------ toasts
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, tone = 'green') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end">
        {toasts.map((t) => (
          <div key={t.id} className={cx('pointer-events-auto max-w-sm rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg', t.tone === 'red' ? 'bg-rose-600' : t.tone === 'amber' ? 'bg-amber-600' : 'bg-emerald-600')}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/** Run an async action with loading state + toast on error/success. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, success) => {
    setBusy(true);
    try {
      const out = await fn();
      if (success) toast(typeof success === 'function' ? success(out) : success);
      return out;
    } catch (e) {
      toast(e.message || 'Failed', 'red');
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [toast]);
  return [run, busy];
}

/**
 * Responsive data table: a normal table on md+ screens, stacked cards on phones.
 * columns: [{ key, label, render?(row), mobile?: 'title' | 'subtitle' | 'badge' | 'hide', className? }]
 * Columns without a mobile role are shown as "label: value" pairs inside each card.
 */
export function DataTable({ columns, rows, rowKey, onRowClick, empty = null, maxHeight }) {
  if (!rows?.length) return empty;
  const val = (c, r) => (c.render ? c.render(r) : r[c.key] ?? '—');
  const title = columns.find((c) => c.mobile === 'title');
  const subtitle = columns.filter((c) => c.mobile === 'subtitle');
  const badge = columns.find((c) => c.mobile === 'badge');
  const rest = columns.filter((c) => !c.mobile);
  const key = (r, i) => (rowKey ? rowKey(r) : i);
  // Container query: the table appears only when the CARD itself is ≥ 48rem wide (works with or without the sidebar).
  return (
    <div className="@container">
      <div className={cx('hidden overflow-x-auto @3xl:block', maxHeight && 'overflow-y-auto')} style={maxHeight ? { maxHeight } : undefined}>
        <table className="table">
          <thead className={maxHeight ? 'sticky top-0 z-10' : undefined}><tr>{columns.map((c) => <th key={c.key || c.label} className={c.thClass}>{c.label}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={key(r, i)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'cursor-pointer' : undefined}>
                {columns.map((c) => <td key={c.key || c.label} className={c.className}>{val(c, r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={cx('divide-y divide-slate-100 @3xl:hidden', maxHeight && 'overflow-y-auto')} style={maxHeight ? { maxHeight } : undefined}>
        {rows.map((r, i) => (
          <li key={key(r, i)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('p-4', onRowClick && 'cursor-pointer active:bg-slate-50')}>
            {(title || badge) && (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {title && <div className="break-words font-semibold text-slate-900">{val(title, r)}</div>}
                  {subtitle.map((c) => <div key={c.key || c.label} className="break-words text-sm text-slate-600">{val(c, r)}</div>)}
                </div>
                {badge && <div className="shrink-0">{val(badge, r)}</div>}
              </div>
            )}
            {rest.length > 0 && (
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {rest.map((c) => (
                  <div key={c.key || c.label} className="min-w-0">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{c.label}</dt>
                    <dd className="break-words">{val(c, r)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Wrapper that scrolls horizontally on small screens. */
export const TableWrap = ({ children }) => <div className="-mx-4 overflow-x-auto sm:mx-0"><div className="inline-block min-w-full align-middle">{children}</div></div>;
