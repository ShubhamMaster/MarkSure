import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, useApi } from '../../api.js';
import { Badge, Button, Card, DataTable, ErrorBox, Field, Input, Loading, Modal, PageHeader, Select, Tabs, num, useAction } from '../../components/ui.jsx';

const blankCourse = () => ({
  code: '', title: '', credits: 4, courseType: 'THEORY', category: 'CORE', schemeId: '', semesterNo: 3, facultyId: '', questions: 'Q1:10,Q2:10,Q3:10,Q4:10,Q5:10,Q6:10',
  components: [
    { code: 'CIA', name: 'Continuous Internal Assessment', maxMarks: 40, minPassPct: 0, isExternal: false, entryMode: 'FACULTY' },
    { code: 'ESE', name: 'End Semester Examination', maxMarks: 60, minPassPct: 40, isExternal: true, entryMode: 'OSM' },
  ],
});

export default function Masters() {
  const [tab, setTab] = useState('courses');
  const depts = useApi('/admin/departments');
  const progs = useApi('/admin/programmes');
  const courses = useApi('/admin/courses');
  const students = useApi('/admin/students');
  const faculty = useApi('/admin/users?role=FACULTY');
  const uni = useApi('/admin/settings/university');
  const [modal, setModal] = useState(null);
  const [settings, setSettings] = useState(null);
  const [run, busy] = useAction();
  useEffect(() => { if (uni.data) setSettings(uni.data); }, [uni.data]);
  const schemes = (progs.data || []).flatMap((p) => p.schemes || []);

  const save = async () => {
    let path; let body; let reload;
    if (modal.kind === 'dept') { path = '/admin/departments'; body = modal.form; reload = depts.reload; }
    if (modal.kind === 'prog') { path = '/admin/programmes'; body = { ...modal.form, departmentId: Number(modal.form.departmentId), durationSemesters: Number(modal.form.durationSemesters), totalCredits: Number(modal.form.totalCredits) }; reload = progs.reload; }
    if (modal.kind === 'course') {
      const f = modal.form;
      const questions = f.questions.trim() ? f.questions.split(',').map((x) => { const [q, m] = x.split(':'); return { q: q.trim(), max: Number(m) }; }) : [];
      path = '/admin/courses';
      body = { ...f, credits: Number(f.credits), schemeId: Number(f.schemeId), semesterNo: Number(f.semesterNo), facultyId: f.facultyId ? Number(f.facultyId) : null, questions, components: f.components.map((c) => ({ ...c, maxMarks: Number(c.maxMarks), minPassPct: Number(c.minPassPct) })) };
      reload = courses.reload;
    }
    const ok = await run(() => api(path, { method: 'POST', body }), 'Saved');
    if (ok) { setModal(null); reload(); }
  };
  const f = modal?.form;
  const setF = (patch) => setModal({ ...modal, form: { ...f, ...patch } });
  const setComp = (i, patch) => setF({ components: f.components.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  return (
    <>
      <PageHeader title="Academic Masters" subtitle="Departments, programmes, schemes, courses and assessment components" />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'courses', label: 'Courses' }, { value: 'programmes', label: 'Programmes' }, { value: 'departments', label: 'Departments' }, { value: 'students', label: 'Students' }, { value: 'settings', label: 'University settings' }]} />

      {tab === 'courses' && (
        <Card title="Courses" actions={<Button size="sm" icon={Plus} onClick={() => setModal({ kind: 'course', form: { ...blankCourse(), schemeId: schemes[0]?.id || '' } })}>Add course</Button>} bodyClass="p-0 sm:p-0">
          {courses.loading ? <Loading /> : courses.error ? <ErrorBox error={courses.error} /> : (
            <DataTable rows={courses.data} rowKey={(c) => c.id} columns={[
              { key: 'code', label: 'Code', className: 'font-semibold', mobile: 'title' },
              { key: 'title', label: 'Title', mobile: 'subtitle' },
              { key: 'semester_no', label: 'Sem' },
              { key: 'credits', label: 'Credits', render: (c) => num(c.credits, 0) },
              { key: 'course_type', label: 'Type', mobile: 'badge', render: (c) => <Badge tone="blue">{c.course_type}</Badge> },
              { key: 'faculty', label: 'Faculty', render: (c) => c.faculty || '—' },
              { key: 'components', label: 'Components', className: 'text-xs', render: (c) => (c.components || []).map((x) => `${x.code} ${num(x.maxMarks, 0)}${x.entryMode === 'OSM' ? ' (OSM)' : ''}`).join(' · ') },
            ]} />
          )}
        </Card>
      )}

      {tab === 'programmes' && (
        <Card title="Programmes & schemes" actions={<Button size="sm" icon={Plus} onClick={() => setModal({ kind: 'prog', form: { code: '', name: '', departmentId: depts.data?.[0]?.id || '', level: 'UG', durationSemesters: 8, totalCredits: 160, schemeCode: '', policyCode: 'BTECH-2024' } })}>Add programme</Button>} bodyClass="p-0 sm:p-0">
          {progs.loading ? <Loading /> : (
            <DataTable rows={progs.data} rowKey={(p) => p.id} columns={[
              { key: 'code', label: 'Code', className: 'font-semibold', mobile: 'title' },
              { key: 'name', label: 'Name', mobile: 'subtitle' },
              { key: 'department', label: 'Dept' }, { key: 'level', label: 'Level' },
              { key: 'total_credits', label: 'Credits' }, { key: 'students', label: 'Students' },
              { key: 'schemes', label: 'Schemes (policy)', className: 'text-xs', render: (p) => (p.schemes || []).map((s) => `${s.code} (${s.policyCode})`).join(', ') },
            ]} />
          )}
        </Card>
      )}

      {tab === 'departments' && (
        <Card title="Departments" actions={<Button size="sm" icon={Plus} onClick={() => setModal({ kind: 'dept', form: { code: '', name: '' } })}>Add department</Button>}>
          <ul className="divide-y divide-slate-100">{(depts.data || []).map((d) => <li key={d.id} className="flex justify-between py-2 text-sm"><span className="font-semibold">{d.code}</span><span>{d.name}</span></li>)}</ul>
        </Card>
      )}

      {tab === 'students' && (
        <Card title={`Students (${students.data?.length || 0})`} bodyClass="p-0 sm:p-0">
          {students.loading ? <Loading /> : (
            <DataTable rows={students.data} rowKey={(s) => s.id} maxHeight="70vh" columns={[
              { key: 'full_name', label: 'Name', mobile: 'title' },
              { key: 'prn', label: 'PRN', className: 'mono text-xs', mobile: 'subtitle', render: (s) => <span className="mono text-xs">{s.prn}</span> },
              { key: 'programme', label: 'Programme' }, { key: 'current_semester', label: 'Sem' }, { key: 'division', label: 'Div' },
              { key: 'abc_id', label: 'ABC ID', render: (s) => <span className="mono text-xs">{s.abc_id}</span> },
              { key: 'cgpa', label: 'CGPA', mobile: 'badge', render: (s) => <span className="font-semibold">{num(s.cgpa)}</span> },
            ]} />
          )}
        </Card>
      )}

      {tab === 'settings' && settings && (
        <Card title="University details (printed on grade cards)">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="University name"><Input value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} /></Field>
            <Field label="Short name"><Input value={settings.shortName} onChange={(e) => setSettings({ ...settings, shortName: e.target.value })} /></Field>
            <Field label="Address" className="sm:col-span-2"><Input value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} /></Field>
            <Field label="Signatory title"><Input value={settings.controllerName} onChange={(e) => setSettings({ ...settings, controllerName: e.target.value })} /></Field>
          </div>
          <Button className="mt-4" loading={busy} onClick={() => run(() => api('/admin/settings/university', { method: 'PUT', body: settings }), 'Settings saved')}>Save</Button>
        </Card>
      )}

      <Modal wide={modal?.kind === 'course'} open={!!modal} onClose={() => setModal(null)} title={{ dept: 'Add department', prog: 'Add programme', course: 'Add course' }[modal?.kind]} footer={<Button loading={busy} onClick={save}>Save</Button>}>
        {modal?.kind === 'dept' && (
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Code"><Input value={f.code} onChange={(e) => setF({ code: e.target.value })} /></Field><Field label="Name"><Input value={f.name} onChange={(e) => setF({ name: e.target.value })} /></Field></div>
        )}
        {modal?.kind === 'prog' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Code"><Input value={f.code} onChange={(e) => setF({ code: e.target.value })} /></Field>
            <Field label="Name"><Input value={f.name} onChange={(e) => setF({ name: e.target.value })} /></Field>
            <Field label="Department"><Select value={f.departmentId} onChange={(e) => setF({ departmentId: e.target.value })}>{(depts.data || []).map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}</Select></Field>
            <Field label="Level"><Select value={f.level} onChange={(e) => setF({ level: e.target.value })}>{['UG', 'PG', 'DIPLOMA', 'PHD'].map((l) => <option key={l}>{l}</option>)}</Select></Field>
            <Field label="Semesters"><Input type="number" value={f.durationSemesters} onChange={(e) => setF({ durationSemesters: e.target.value })} /></Field>
            <Field label="Total credits"><Input type="number" value={f.totalCredits} onChange={(e) => setF({ totalCredits: e.target.value })} /></Field>
            <Field label="Scheme code" hint="e.g. MTECH-2026"><Input value={f.schemeCode} onChange={(e) => setF({ schemeCode: e.target.value })} /></Field>
            <Field label="Policy code"><Input value={f.policyCode} onChange={(e) => setF({ policyCode: e.target.value })} /></Field>
          </div>
        )}
        {modal?.kind === 'course' && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Code"><Input value={f.code} onChange={(e) => setF({ code: e.target.value })} /></Field>
              <Field label="Title" className="sm:col-span-2"><Input value={f.title} onChange={(e) => setF({ title: e.target.value })} /></Field>
              <Field label="Credits"><Input type="number" value={f.credits} onChange={(e) => setF({ credits: e.target.value })} /></Field>
              <Field label="Type"><Select value={f.courseType} onChange={(e) => setF({ courseType: e.target.value })}>{['THEORY', 'PRACTICAL', 'PROJECT', 'AUDIT'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
              <Field label="Semester"><Input type="number" value={f.semesterNo} onChange={(e) => setF({ semesterNo: e.target.value })} /></Field>
              <Field label="Scheme"><Select value={f.schemeId} onChange={(e) => setF({ schemeId: e.target.value })}>{schemes.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}</Select></Field>
              <Field label="Faculty"><Select value={f.facultyId} onChange={(e) => setF({ facultyId: e.target.value })}><option value="">—</option>{(faculty.data || []).map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</Select></Field>
              <Field label="Paper questions (q:max, …)" hint="Must add up to the OSM component maximum"><Input value={f.questions} onChange={(e) => setF({ questions: e.target.value })} /></Field>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between"><p className="label">Assessment components</p><Button size="sm" variant="secondary" icon={Plus} onClick={() => setF({ components: [...f.components, { code: '', name: '', maxMarks: 25, minPassPct: 40, isExternal: false, entryMode: 'FACULTY' }] })}>Component</Button></div>
              {f.components.map((c, i) => (
                <div key={i} className="mb-2 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-7">
                  <Input placeholder="Code" value={c.code} onChange={(e) => setComp(i, { code: e.target.value })} />
                  <Input placeholder="Name" className="col-span-1 sm:col-span-2" value={c.name} onChange={(e) => setComp(i, { name: e.target.value })} />
                  <Input type="number" placeholder="Max" value={c.maxMarks} onChange={(e) => setComp(i, { maxMarks: e.target.value })} />
                  <Input type="number" placeholder="Min %" value={c.minPassPct} onChange={(e) => setComp(i, { minPassPct: e.target.value })} />
                  <Select value={`${c.isExternal ? 'EXT' : 'INT'}-${c.entryMode}`} onChange={(e) => { const [x, m] = e.target.value.split('-'); setComp(i, { isExternal: x === 'EXT', entryMode: m }); }}>
                    <option value="INT-FACULTY">Internal · faculty</option><option value="EXT-FACULTY">External · faculty</option><option value="EXT-OSM">External · OSM</option>
                  </Select>
                  <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setF({ components: f.components.filter((_, j) => j !== i) })} />
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
