import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BarChart3, Bell, BookOpenCheck, ClipboardList, FileBadge2, FileCheck2, FileText, GraduationCap, LayoutDashboard,
  LifeBuoy, LogOut, Megaphone, Menu, PenLine, Scale, ScrollText, Settings2, ShieldCheck, UserCircle2, Users, X,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { cx, fmtDateTime } from './ui.jsx';

const NAV = {
  STUDENT: [
    { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/student/results', label: 'My Results', icon: GraduationCap },
    { to: '/student/services', label: 'Post-Result Services', icon: Scale },
    { to: '/student/requests', label: 'My Requests', icon: ClipboardList },
    { to: '/student/documents', label: 'Documents', icon: FileBadge2 },
    { to: '/student/grievances', label: 'Grievances', icon: LifeBuoy },
  ],
  FACULTY: [
    { to: '/staff/marks', label: 'Marks Entry', icon: PenLine },
    { to: '/staff/risk', label: 'Early Warning', icon: Activity },
    { to: '/staff/notices', label: 'Notices', icon: Megaphone },
  ],
  HOD: [
    { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/staff/marks', label: 'Marks Approval', icon: FileCheck2 },
    { to: '/staff/analytics', label: 'Result Analytics', icon: BarChart3 },
    { to: '/staff/risk', label: 'Early Warning', icon: Activity },
    { to: '/staff/notices', label: 'Notices', icon: Megaphone },
  ],
  EXAMINER: [
    { to: '/examiner', label: 'Evaluation Queue', icon: BookOpenCheck, end: true },
  ],
  COE: [
    { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/staff/sessions', label: 'Exam Sessions & Results', icon: GraduationCap },
    { to: '/staff/marks', label: 'Marks Sheets', icon: FileCheck2 },
    { to: '/staff/requests', label: 'Revaluation Desk', icon: Scale },
    { to: '/staff/analytics', label: 'Result Analytics', icon: BarChart3 },
    { to: '/staff/risk', label: 'Early Warning', icon: Activity },
    { to: '/staff/policies', label: 'Ordinance Policies', icon: Settings2 },
    { to: '/staff/grievances', label: 'Grievances', icon: LifeBuoy },
    { to: '/staff/notices', label: 'Notices', icon: Megaphone },
    { to: '/staff/audit', label: 'Audit Ledger', icon: ShieldCheck },
  ],
  ADMIN: [
    { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/staff/users', label: 'Users', icon: Users },
    { to: '/staff/masters', label: 'Academic Masters', icon: ScrollText },
    { to: '/staff/sessions', label: 'Exam Sessions', icon: GraduationCap },
    { to: '/staff/policies', label: 'Ordinance Policies', icon: Settings2 },
    { to: '/staff/notices', label: 'Notices', icon: Megaphone },
    { to: '/staff/audit', label: 'Audit Ledger', icon: ShieldCheck },
  ],
};

export function Logo({ light = false }) {
  return (
    <span className="flex items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white shadow-sm">
        <svg viewBox="0 0 64 64" className="h-5 w-5"><path d="M17 33l10 10 20-22" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      <span className={cx('text-lg font-extrabold tracking-tight', light ? 'text-white' : 'text-slate-900')}>Mark<span className="text-brand-500">Sure</span></span>
    </span>
  );
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unread: 0 });
  const ref = useRef(null);
  const nav = useNavigate();
  const load = () => api('/notifications').then(setData).catch(() => {});
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const toggle = async () => {
    setOpen((o) => !o);
    if (!open && data.unread) {
      await api('/notifications/read-all', { method: 'POST' }).catch(() => {});
      setData((d) => ({ ...d, unread: 0 }));
    }
  };
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={toggle} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {data.unread > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">{data.unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <p className="border-b border-slate-100 px-4 py-2 text-sm font-semibold">Notifications</p>
          <ul className="max-h-96 overflow-y-auto">
            {data.items.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">No notifications yet</li>}
            {data.items.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => { setOpen(false); if (n.link) nav(n.link); }} className={cx('block w-full px-4 py-3 text-left hover:bg-slate-50', !n.is_read && 'bg-brand-50/50')}>
                  <p className="text-sm font-medium text-slate-800">{n.title}</p>
                  {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.body}</p>}
                  <p className="mt-1 text-[11px] text-slate-400">{fmtDateTime(n.created_at)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, university, logout } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  useEffect(() => setDrawer(false), [loc.pathname]);
  const items = NAV[user.role] || [];

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Link to="/"><Logo light /></Link>
        <button type="button" className="rounded-lg p-1 text-slate-300 lg:hidden" onClick={() => setDrawer(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
      </div>
      <p className="px-5 pb-3 text-[11px] leading-tight text-slate-400">{university?.name}</p>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {items.map((i) => (
          <li key={i.to}>
            <NavLink
              to={i.to} end={i.end}
              className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white')}
            >
              <i.icon className="h-4 w-4" />{i.label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-white/10 p-3">
        <NavLink to="/profile" className={({ isActive }) => cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm', isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5')}>
          <UserCircle2 className="h-4 w-4" />Profile & security
        </NavLink>
        <Link to="/verify" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-white/5"><FileText className="h-4 w-4" />Verify a document</Link>
        <button type="button" onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-white/5"><LogOut className="h-4 w-4" />Sign out</button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-full lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-slate-900 lg:block">{sidebar}</aside>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-slate-900 shadow-xl">{sidebar}</aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
        <button type="button" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
        <div className="lg:hidden"><Logo /></div>
        <div className="ml-auto flex items-center gap-2">
          <Notifications />
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold leading-tight text-slate-800">{user.fullName}</p>
            <p className="text-xs text-slate-500">{user.role === 'STUDENT' ? user.prn : user.role === 'COE' ? 'Controller of Examinations' : user.role.charAt(0) + user.role.slice(1).toLowerCase()}</p>
          </div>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{user.fullName.split(' ').filter((w) => !w.endsWith('.')).map((w) => w[0]).slice(0, 2).join('')}</span>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"><Outlet /></main>
    </div>
  );
}
