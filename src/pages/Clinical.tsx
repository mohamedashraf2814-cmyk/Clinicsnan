import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, CalendarPlus, CheckCircle2, ClipboardList, FlaskConical, PackageMinus, Pill, Play, Receipt, RotateCcw, Stethoscope, Trash2 } from 'lucide-react'
import type { ClinicalVisit, ID } from '../types'
import { Avatar, Badge, Button, DataTable, Dl, Empty, Field, FilterBar, Input, PageHeader, Panel, RangePicker, SearchInput, Select, Tabs, Textarea, useRange } from '../components/ui'
import { Name, PatientCell } from '../components/shared'
import { WhatsApp } from '../components/WhatsApp'
import { MSG } from '../lib/whatsapp'
import { Odontogram } from '../components/Odontogram'
import { DentistSelect } from '../dialogs/people'
import { getDB, useCurrentUser, useDB } from '../store/db'
import { confirmDialog, run } from '../store/ui'
import { completeVisit, deleteVisit, patchVisit } from '../services/clinical'
import { startSession } from '../services/appointments'
import { openDialog } from '../dialogs/open'
import { canOpen } from '../nav'
import { byId, inRange, indexBy, invoiceTotals } from '../lib/finance'
import { addDays, fmtAge, fmtDate, fmtTime, matches, money, today } from '../lib/format'
import { APPT, INVOICE, PLAN, VISIT } from '../lib/status'

export default function Clinical() {
  const db = useDB(), nav = useNavigate(), user = useCurrentUser(), T = today(), st = useRange('30')
  const [dentist, setD] = useState<ID>(user.role === 'dentist' ? user.id : ''), [q, setQ] = useState(''), [status, setS] = useState('')
  const queue = db.appointments.filter((a) => a.date === T && (!dentist || a.dentistId === dentist) && ['arrived', 'waiting', 'in_session'].includes(a.status)).sort((a, b) => (a.status === 'in_session' ? -1 : b.status === 'in_session' ? 1 : a.start.localeCompare(b.start)))
  const rows = useMemo(() => db.visits.filter((v) => inRange(v.date, st.range) && (!dentist || v.dentistId === dentist) && (!status || v.status === status) && matches(q, byId(db.patients, v.patientId)?.name, v.number, v.diagnosis, v.treatmentNotes, v.findings)), [db, st.range, dentist, status, q])
  return (
    <div className="space-y-4">
      <PageHeader title="الملف الطبي" sub="الزيارات والفحص والتشخيص الذي يسجله الطبيب"><span className="[&>select]:w-auto"><DentistSelect all="كل الأطباء" value={dentist} onChange={setD} /></span></PageHeader>
      <Panel title="المرضى الموجودون الآن">{queue.length ? <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{queue.map((a) => { const p = byId(db.patients, a.patientId); return <li key={a.id} className="rounded-xl border p-3"><div className="flex items-center gap-3"><Avatar name={p?.name ?? ''} size={42} /><span className="min-w-0 flex-1"><b className="block truncate">{p?.name}</b><span className="text-[13px] text-soft">{fmtTime(a.start)}، {a.type}، <Name of="rooms" id={a.roomId} /></span></span><Badge meta={APPT[a.status]} /></div>{!!p?.allergies.length && <p className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-[#a32016]"><AlertTriangle size={14} />حساسية: {p.allergies.join('، ')}</p>}<Button size="sm" variant="teal" icon={Play} className="mt-3 w-full" onClick={() => run(() => nav(`/clinical/${startSession(a.id)}`))}>{a.status === 'in_session' ? 'متابعة الجلسة' : 'بدء الجلسة'}</Button></li> })}</ul> : <Empty icon={Stethoscope} title="لا يوجد مرضى في الانتظار" body="يظهر المريض هنا بعد تسجيل وصوله من الاستقبال" />}</Panel>
      <div className="panel overflow-hidden"><FilterBar><SearchInput className="w-full sm:w-64" value={q} onChange={setQ} placeholder="مريض، تشخيص، أو إجراء" /><Select aria-label="الحالة" placeholder="كل الزيارات" value={status} onChange={(e) => setS(e.target.value)} options={[['open', 'مفتوحة'], ['completed', 'مكتملة']]} /><RangePicker state={st} presets={['today', '7', '30', 'custom']} /></FilterBar>
        <DataTable rows={rows} sort={['d', 'desc']} onRow={(v) => nav(`/clinical/${v.id}`)} empty={<Empty title="لا توجد زيارات مطابقة" />} columns={[{ key: 'p', header: 'المريض', cell: (v) => <PatientCell id={v.patientId} /> }, { key: 'd', header: 'التاريخ', sort: (v) => v.date + v.number, cell: (v) => fmtDate(v.date) }, { key: 'dr', header: 'الطبيب', cell: (v) => <Name of="employees" id={v.dentistId} /> }, { key: 'dx', header: 'التشخيص', cell: (v) => v.diagnosis || '—' }, { key: 'tx', header: 'الإجراء', cell: (v) => v.treatmentNotes || '—' }, { key: 'f', header: 'المتابعة', sort: (v) => v.followUp, cell: (v) => fmtDate(v.followUp) }, { key: 's', header: 'الحالة', cell: (v) => <Badge meta={VISIT[v.status]} /> }]} /></div>
    </div>
  )
}

/** قوالب شكلية تساعد على التنظيم فقط ولا تقترح تشخيصًا أو علاجًا */
const TEMPLATES: Record<string, Partial<ClinicalVisit>> = {
  'كشف أول': { complaint: 'الشكوى: \nبدأت منذ: ', examination: 'الأنسجة الرخوة: \nاللثة: \nالأسنان: \nالإطباق: ', findings: 'الأشعة: ' },
  'متابعة': { complaint: 'سبب المتابعة: ', examination: 'مكان الإجراء السابق: \nالأعراض الحالية: ' },
  'بعد جراحة': { complaint: 'متابعة بعد إجراء جراحي بتاريخ: ', examination: 'الجرح: \nالخيوط: \nالتورم: ', instructions: '' },
}
type Key = 'complaint' | 'examination' | 'findings' | 'diagnosis' | 'treatmentNotes' | 'recommended' | 'instructions'
const FIELDS: [Key, string, string, boolean?][] = [['complaint', 'الشكوى الرئيسية', 'كما وصفها المريض'], ['examination', 'الفحص الإكلينيكي', 'نتائج الفحص داخل الفم وخارجه'], ['findings', 'الملاحظات الإكلينيكية', 'أرقام الأسنان، نتائج الأشعة'], ['diagnosis', 'تشخيص الطبيب', 'يكتبه الطبيب المعالج', true], ['treatmentNotes', 'ما تم في الجلسة', 'الإجراء والمواد المستخدمة'], ['recommended', 'إجراءات يوصي بها الطبيب', ''], ['instructions', 'تعليمات للمريض', '']]

export function VisitPage() {
  const { id = '' } = useParams(), db = useDB(), nav = useNavigate(), user = useCurrentUser(), v = byId(db.visits, id), [tab, setTab] = useState<'notes' | 'teeth' | 'history'>('notes')
  const [f, setF] = useState<Partial<ClinicalVisit>>({})
  const draft = useRef(f)
  draft.current = f
  // عند مغادرة الصفحة تُحفظ آخر كلمات لم يصلها الحفظ التلقائي بعد
  useEffect(() => { setF({}); return () => { if (Object.keys(draft.current).length && byId(getDB().visits, id)) patchVisit(id, draft.current) } }, [id])
  // حفظ المسودة تلقائيًا بعد التوقف عن الكتابة
  useEffect(() => { if (!Object.keys(f).length) return; const t = setTimeout(() => patchVisit(id, f), 500); return () => clearTimeout(t) }, [f, id])
  if (!v) return <Empty title="الزيارة غير موجودة" action={<Button onClick={() => nav('/clinical')}>كل الزيارات</Button>} />
  const p = byId(db.patients, v.patientId), x = { ...v, ...f }, ro = v.status === 'completed', fin = canOpen(user.role, '/billing')
  const plans = (indexBy(db.plans, 'patientId').get(v.patientId) ?? []).filter((z) => !['completed', 'cancelled'].includes(z.status)), rx = db.prescriptions.filter((r) => r.visitId === id), inv = v.appointmentId ? db.invoices.find((i) => i.appointmentId === v.appointmentId && !i.cancelled) : undefined
  const used = db.movements.filter((m) => m.patientId === v.patientId && m.type === 'usage').slice(-5), old = (indexBy(db.visits, 'patientId').get(v.patientId) ?? []).filter((o) => o.id !== id).sort((a, b) => b.date.localeCompare(a.date))
  const set = (k: Partial<ClinicalVisit>) => setF((z) => ({ ...z, ...k }))
  const finish = () => run(() => { patchVisit(id, f); completeVisit(id) }, 'تم إنهاء الزيارة')
  return (
    <div className="space-y-4">
      <nav aria-label="مسار الصفحة" className="text-[13.5px] text-soft"><Link to="/clinical" className="hover:text-brand">الملف الطبي</Link> / <span className="text-ink">{v.number}</span></nav>
      <section className="panel flex flex-wrap items-center gap-4 p-4"><Avatar name={p?.name ?? ''} size={52} /><div className="min-w-48 flex-1"><div className="flex flex-wrap items-center gap-2"><Link to={`/patients/${v.patientId}`} className="text-[20px] font-bold hover:text-brand">{p?.name}</Link><Badge meta={VISIT[v.status]} /></div><p className="text-soft">{p && fmtAge(p.birthDate)}، {fmtDate(v.date)}، <Name of="employees" id={v.dentistId} /></p></div>
        <div className="flex flex-wrap gap-2">{ro ? <Button variant="outline" icon={RotateCcw} onClick={async () => { if (await confirmDialog({ title: 'إعادة فتح الزيارة؟', body: 'ستتمكن من تعديل السجل الطبي مرة أخرى.', confirm: 'إعادة الفتح' })) run(() => patchVisit(id, { status: 'open' }), 'الزيارة مفتوحة للتعديل') }}>إعادة فتح</Button> : <><Button variant="softDanger" icon={Trash2} onClick={async () => { if (await confirmDialog({ title: 'حذف الزيارة؟', body: 'تُحذف بيانات هذه الزيارة نهائيًا، ويبقى الموعد.', confirm: 'حذف الزيارة', danger: true })) { nav('/clinical'); run(() => deleteVisit(id), 'تم حذف الزيارة') } }}>حذف</Button><Button variant="teal" icon={CheckCircle2} onClick={finish}>إنهاء الزيارة</Button></>}</div></section>
      {(!!p?.allergies.length || !!p?.chronic.length || p?.medications) && <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl bg-[#fce8e6] px-4 py-2.5 text-[14px] text-[#8b1d14]"><AlertTriangle size={18} />{!!p?.allergies.length && <b>حساسية: {p.allergies.join('، ')}</b>}{!!p?.chronic.length && <span>أمراض مزمنة: {p.chronic.join('، ')}</span>}{p?.medications && <span>أدوية: {p.medications}</span>}</div>}
      <Tabs value={tab} onChange={setTab} options={[['notes', 'سجل الزيارة'], ['teeth', 'مخطط الأسنان'], ['history', 'الزيارات السابقة', old.length]]} />
      {tab === 'teeth' && <Odontogram patientId={v.patientId} />}
      {tab === 'history' && <Panel flush>{old.length ? <ul className="divide-y">{old.map((o) => <li key={o.id}><Link to={`/clinical/${o.id}`} className="block px-4 py-3 hover:bg-tint"><b>{fmtDate(o.date)}</b> <span className="text-soft"><Name of="employees" id={o.dentistId} /></span><p>{[o.findings, o.diagnosis, o.treatmentNotes].filter(Boolean).join('، ') || 'بدون تفاصيل'}</p></Link></li>)}</ul> : <Empty title="هذه أول زيارة مسجلة" />}</Panel>}
      {tab === 'notes' && <div className="grid items-start gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Panel title="سجل الزيارة" action={ro ? <span className="text-[13px] text-soft">للقراءة فقط</span> : <Select aria-label="قالب" className="w-auto" value="" placeholder="إدراج قالب" onChange={(e) => { const t = TEMPLATES[e.target.value]; if (t) set(Object.fromEntries(Object.entries(t).filter(([k]) => !x[k as Key]))) }} options={Object.keys(TEMPLATES).map((k) => [k, k] as const)} />}>
          <fieldset disabled={ro} className="space-y-3.5">{FIELDS.map(([k, l, ph, req]) => <Field key={k} label={l} required={req}><Textarea rows={k === 'examination' ? 4 : 2} value={x[k]} placeholder={ph} onChange={(e) => set({ [k]: e.target.value })} /></Field>)}
            <Field label="موعد المتابعة"><div className="flex flex-wrap gap-2"><Input type="date" className="w-auto" min={v.date} value={x.followUp} onChange={(e) => set({ followUp: e.target.value })} />{[7, 14, 30].map((n) => <Button key={n} size="sm" variant="outline" className="min-h-10" onClick={() => set({ followUp: addDays(today(), n) })}>بعد {n} يوم</Button>)}{x.followUp && <Button size="sm" variant="ghost" className="min-h-10" icon={CalendarPlus} onClick={() => openDialog('appointment', { patientId: v.patientId, dentistId: v.dentistId, date: x.followUp || undefined })}>احجزه</Button>}</div></Field></fieldset>
          <p className="mt-3 border-t pt-3 text-[13px] text-soft">التشخيص والقرار العلاجي مسؤولية الطبيب المعالج. تُحفظ المسودة تلقائيًا أثناء الكتابة.</p>
        </Panel>
        <div className="space-y-4">
          <Panel title="خطوات تالية"><div className="grid gap-2">{ro && <WhatsApp label="إرسال التعليمات والمتابعة" patientId={v.patientId} kind="care" refId={id} text={() => MSG.care(db, v)} />}<Button variant="outline" icon={ClipboardList} onClick={() => openDialog('plan', { patientId: v.patientId, dentistId: v.dentistId })}>خطة علاج</Button><Button variant="outline" icon={Pill} onClick={() => openDialog('rx', { patientId: v.patientId, dentistId: v.dentistId, visitId: id })}>روشتة</Button><Button variant="outline" icon={FlaskConical} onClick={() => openDialog('lab', { patientId: v.patientId, dentistId: v.dentistId })}>حالة معمل</Button><Button variant="outline" icon={PackageMinus} onClick={() => openDialog('stock', { type: 'usage', patientId: v.patientId, dentistId: v.dentistId })}>صرف مستلزمات</Button>{fin && !inv && <Button variant="outline" icon={Receipt} onClick={() => openDialog('invoice', { patientId: v.patientId, dentistId: v.dentistId, appointmentId: v.appointmentId })}>فاتورة الجلسة</Button>}</div></Panel>
          {inv && fin && (() => { const t = invoiceTotals(db, inv); return <Panel title="فاتورة الجلسة" action={<Badge meta={INVOICE[t.status]} />}><Dl rows={[['الرقم', <Link to={`/billing/${inv.id}`} className="text-brand">{inv.number}</Link>], ['الإجمالي', money(t.total)], ['المتبقي', money(t.remaining)]]} /></Panel> })()}
          {!!plans.length && <Panel title="خطط علاج جارية"><ul className="space-y-2">{plans.map((z) => <li key={z.id}><Link to={`/plans/${z.id}`} className="flex items-center justify-between gap-2 hover:text-brand"><span>{z.title}</span><Badge meta={PLAN[z.status]} /></Link></li>)}</ul></Panel>}
          {!!rx.length && <Panel title="روشتات الزيارة"><ul className="space-y-1">{rx.map((r) => <li key={r.id}>{r.number}: {r.items.map((i) => i.drug).join('، ')}</li>)}</ul></Panel>}
          {!!used.length && <Panel title="مستلزمات صُرفت للمريض"><ul className="space-y-1">{used.map((m) => <li key={m.id} className="flex justify-between"><span>{byId(db.inventory, m.itemId)?.name}</span><span className="tnum text-soft">{-m.delta} {byId(db.inventory, m.itemId)?.unit}</span></li>)}</ul></Panel>}
        </div></div>}
    </div>
  )
}
