import { useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CalendarPlus, FileText, FlaskConical, Pencil, Phone, Pill, Plus, Printer, Receipt, Stethoscope, Trash2, Upload } from 'lucide-react'
import type { Patient } from '../types'
import { Alert, Avatar, Badge, Button, DataTable, Dl, Empty, IconButton, Modal, Panel, Progress, Select, Stats, Tabs } from '../components/ui'
import { apptColumns, InvoiceActions, Name, PaymentActions, useInvoiceColumns, usePaymentColumns } from '../components/shared'
import { WhatsApp } from '../components/WhatsApp'
import { MSG } from '../lib/whatsapp'
import { Odontogram } from '../components/Odontogram'
import { useCurrentUser, useDB } from '../store/db'
import { confirmDialog, printDoc, run, toast } from '../store/ui'
import { addAttachment, patientStatus, removeAttachment } from '../services/patients'
import { createVisit, deletePrescription } from '../services/clinical'
import { openDialog } from '../dialogs/open'
import { canOpen } from '../nav'
import { readAttachment } from '../lib/files'
import { byId, indexBy, patientBalance, planTotals } from '../lib/finance'
import { dayOf, fmtAge, fmtDate, fmtTime, money, num, relDay, today } from '../lib/format'
import { CONDITION } from '../lib/dental'
import { LAB, PATIENT, PLAN, VISIT } from '../lib/status'
import { RxDoc, StatementDoc } from '../print/docs'
import { askDeletePatient } from './Patients'

type Tab = 'overview' | 'appointments' | 'history' | 'teeth' | 'plans' | 'visits' | 'prescriptions' | 'invoices' | 'payments' | 'files'
export default function PatientProfile() {
  const { id = '' } = useParams(), db = useDB(), nav = useNavigate(), user = useCurrentUser(), [sp, setSp] = useSearchParams()
  const tab = (sp.get('tab') ?? 'overview') as Tab, setTab = (t: Tab) => setSp({ tab: t }, { replace: true })
  const p = byId(db.patients, id), invCols = useInvoiceColumns(false), payCols = usePaymentColumns(false)
  if (!p) return <Empty title="ملف المريض غير موجود" action={<Button onClick={() => nav('/patients')}>كل المرضى</Button>} />
  const by = <T extends { patientId: string }>(xs: readonly T[]) => indexBy(xs, 'patientId' as keyof T & string).get(id) ?? []
  const appts = by(db.appointments), visits = by(db.visits), plans = by(db.plans), rx = by(db.prescriptions), invoices = by(db.invoices), pays = by(db.payments), files = by(db.attachments), labs = by(db.labCases), teeth = by(db.teeth)
  const b = patientBalance(db, id), next = appts.filter((a) => a.status === 'confirmed' && a.date >= today()).sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start))[0]
  const doctor = user.role === 'dentist' ? user.id : next?.dentistId ?? appts.at(-1)?.dentistId ?? db.employees.find((e) => e.role === 'dentist')?.id ?? ''
  const newVisit = () => { const v = run(() => createVisit({ patientId: id, dentistId: doctor, date: today() })); if (v) nav(`/clinical/${v}`) }
  const fin = canOpen(user.role, '/billing')
  const visitsList = (n?: number) => visits.length ? <ul className="divide-y">{[...visits].sort((a, z) => z.date.localeCompare(a.date)).slice(0, n).map((v) => <li key={v.id}><Link to={`/clinical/${v.id}`} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 hover:bg-tint"><span className="min-w-0"><b className="block font-medium">{v.treatmentNotes || v.complaint || 'زيارة بدون تفاصيل بعد'}</b><span className="text-[13px] text-soft">{fmtDate(v.date)}، <Name of="employees" id={v.dentistId} />{v.findings && `، ${v.findings}`}</span></span><Badge meta={VISIT[v.status]} /></Link></li>)}</ul> : <Empty icon={Stethoscope} title="لا توجد زيارات" action={canOpen(user.role, '/clinical') && <Button onClick={newVisit}>فتح زيارة</Button>} />
  return (
    <div className="space-y-4">
      <nav aria-label="مسار الصفحة" className="text-[13.5px] text-soft"><Link to="/patients" className="hover:text-brand">المرضى</Link> / <span className="text-ink">{p.name}</span></nav>
      <section className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-4">
          <Avatar name={p.name} size={60} />
          <div className="min-w-52 flex-1"><div className="flex flex-wrap items-center gap-2"><h1 className="text-[22px] leading-tight font-bold">{p.name}</h1><Badge meta={PATIENT[patientStatus(db, id)]} /></div>
            <p className="tnum mt-1 text-soft">{p.number}&rlm;، {p.gender === 'male' ? 'ذكر' : 'أنثى'}، {fmtAge(p.birthDate)}</p><a href={`tel:${p.phone}`} className="tnum mt-1 inline-flex items-center gap-1.5 text-brand"><Phone size={14} /><bdi dir="ltr">{p.phone}</bdi></a></div>
          <div className="flex flex-wrap gap-2"><WhatsApp patientId={id} kind="hello" refId={id} text={() => MSG.hello(db, p)} /><Button variant="outline" icon={Pencil} onClick={() => openDialog('patient', { id })}>تعديل</Button><Button variant="outline" icon={CalendarPlus} onClick={() => openDialog('appointment', { patientId: id })}>حجز موعد</Button>{canOpen(user.role, '/clinical') && <Button variant="teal" icon={Stethoscope} onClick={newVisit}>زيارة جديدة</Button>}</div>
        </div>
        {(!!p.allergies.length || !!p.chronic.length || p.clinicalNotes) && <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">{p.allergies.map((a) => <span key={a} className="flex items-center gap-1.5 rounded-full bg-[#fce8e6] px-3 py-1 text-[13.5px] font-semibold text-[#a32016]"><AlertTriangle size={14} />حساسية: {a}</span>)}{p.chronic.map((a) => <span key={a} className="rounded-full bg-[#fdf0d9] px-3 py-1 text-[13.5px] font-medium text-[#8a5205]">{a}</span>)}{p.clinicalNotes && <span className="text-[13.5px] text-soft">{p.clinicalNotes}</span>}</div>}
      </section>
      <Tabs<Tab> value={tab} onChange={setTab} options={[['overview', 'نظرة عامة'], ['appointments', 'المواعيد', appts.length], ['history', 'التاريخ المرضي'], ['teeth', 'مخطط الأسنان', teeth.filter((t) => t.conditions.some((c) => c !== 'sound')).length], ['plans', 'خطط العلاج', plans.length], ['visits', 'الزيارات', visits.length], ['prescriptions', 'الروشتات', rx.length], ...(fin ? ([['invoices', 'الفواتير', invoices.length], ['payments', 'المدفوعات', pays.length]] as [Tab, string, number][]) : []), ['files', 'المرفقات', files.length]]} />

      {tab === 'overview' && <>
        <Stats items={[{ label: 'الموعد القادم', value: next ? relDay(next.date) : 'لا يوجد', note: next && fmtTime(next.start) }, { label: 'زيارات مكتملة', value: num(visits.filter((v) => v.status === 'completed').length), note: visits.length ? `آخرها ${fmtDate(visits.reduce((m, v) => (v.date > m ? v.date : m), ''))}` : undefined }, ...(fin ? [{ label: 'إجمالي المدفوع', value: money(b.paid), note: `من ${money(b.billed)}` }, { label: 'المستحق', value: money(b.remaining), tone: (b.remaining > 0 ? 'amber' : 'green') as 'amber' | 'green', onClick: () => setTab('invoices') }] : [])]} />
        <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-4"><Panel flush title="آخر الزيارات">{visitsList(4)}</Panel>
            {plans.filter((x) => !['completed', 'cancelled'].includes(x.status)).map((x) => { const t = planTotals(db, x); return <Panel key={x.id} title={x.title} action={<Badge meta={PLAN[x.status]} />}><Progress value={t.progress} label="تقدم الخطة" /><div className="mt-2 flex justify-between text-[13.5px] text-soft"><span>{t.done} من {x.items.length} إجراءات</span><Link to={`/plans/${x.id}`} className="font-medium text-brand">فتح الخطة</Link></div></Panel> })}</div>
          <div className="space-y-4"><Panel title="بيانات التواصل"><Dl rows={[['الهاتف', <bdi dir="ltr">{p.phone}</bdi>], p.phone2 && ['هاتف آخر', <bdi dir="ltr">{p.phone2}</bdi>], ['العنوان', p.address || '—'], ['تاريخ الميلاد', fmtDate(p.birthDate)], ['تاريخ التسجيل', fmtDate(p.registeredAt)], ['الطوارئ', p.emergencyName ? `${p.emergencyName} ${p.emergencyPhone}` : '—']]} /></Panel>
            <Panel title="حالات الأسنان" action={<Button size="sm" variant="ghost" onClick={() => setTab('teeth')}>المخطط</Button>}>{teeth.some((t) => t.conditions.some((c) => c !== 'sound')) ? <ul className="flex flex-wrap gap-1.5">{teeth.flatMap((t) => t.conditions.filter((c) => c !== 'sound').map((c) => <li key={t.id + c} className="flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px]"><span className="size-2 rounded-full" style={{ background: CONDITION[c].color }} /><b className="tnum">{t.tooth}</b>{CONDITION[c].label}</li>))}</ul> : <p className="text-soft">لا توجد حالات مسجلة</p>}</Panel>
            {!!labs.length && <Panel title="حالات المعمل"><ul className="space-y-2">{labs.map((l) => <li key={l.id} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><FlaskConical size={15} className="text-faint" />{l.caseType}</span><Badge meta={LAB[l.status]} /></li>)}</ul></Panel>}
            {!appts.length && !invoices.length && <Button variant="softDanger" icon={Trash2} onClick={() => askDeletePatient(p, () => nav('/patients'))}>حذف الملف</Button>}</div>
        </div></>}
      {tab === 'appointments' && <div className="panel overflow-hidden"><DataTable rows={appts} columns={apptColumns({ date: true })} sort={['when', 'desc']} onRow={(a) => openDialog('appointmentView', { id: a.id })} empty={<Empty title="لا توجد مواعيد" action={<Button onClick={() => openDialog('appointment', { patientId: id })}>حجز موعد</Button>} />} /></div>}
      {tab === 'history' && <Panel title="التاريخ المرضي" action={<Button size="sm" variant="outline" icon={Pencil} onClick={() => openDialog('patient', { id })}>تعديل</Button>}><Dl rows={[['الحساسية', p.allergies.join('، ') || 'لا يوجد مسجل'], ['الأمراض المزمنة', p.chronic.join('، ') || 'لا يوجد مسجل'], ['الأدوية الحالية', p.medications || '—'], ['التاريخ المرضي', p.medicalHistory || '—'], ['إجراءات أسنان سابقة', p.previousDental || '—'], ['ملاحظات للطبيب', p.clinicalNotes || '—']]} /></Panel>}
      {tab === 'teeth' && <Odontogram key={id} patientId={id} />}
      {tab === 'plans' && <div className="space-y-3"><Button icon={Plus} onClick={() => openDialog('plan', { patientId: id, dentistId: doctor })}>خطة علاج جديدة</Button>{plans.length ? plans.map((x) => { const t = planTotals(db, x); return <Link key={x.id} to={`/plans/${x.id}`} className="panel block p-4 hover:border-[#a9bdd3]"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-[16px]">{x.title}</b><Badge meta={PLAN[x.status]} /></div><p className="mb-3 text-[13.5px] text-soft">{x.number}&rlm;، {fmtDate(x.createdAt)}، <Name of="employees" id={x.dentistId} /></p><Progress value={t.progress} label="تقدم الخطة" />{fin && <p className="mt-2 text-[13.5px]">الصافي <b>{money(t.net)}</b>، المدفوع <b>{money(t.paid)}</b>، المتبقي <b>{money(t.remaining)}</b></p>}</Link> }) : <div className="panel"><Empty title="لا توجد خطط علاج" /></div>}</div>}
      {tab === 'visits' && <Panel flush title="الزيارات" action={canOpen(user.role, '/clinical') && <Button size="sm" icon={Plus} onClick={newVisit}>زيارة جديدة</Button>}>{visitsList()}</Panel>}
      {tab === 'prescriptions' && <div className="space-y-3"><Button icon={Plus} onClick={() => openDialog('rx', { patientId: id, dentistId: doctor })}>روشتة جديدة</Button>{rx.length ? [...rx].reverse().map((r) => <Panel key={r.id} title={`${r.number}\u200F، ${fmtDate(r.date)}`} action={<span className="flex"><IconButton icon={Printer} label="طباعة الروشتة" onClick={() => printDoc(r.number, <RxDoc rx={r} />)} /><IconButton icon={Trash2} label="حذف الروشتة" tone="danger" onClick={async () => { if (await confirmDialog({ title: `حذف ${r.number}؟`, confirm: 'حذف الروشتة', danger: true })) run(() => deletePrescription(r.id), 'تم حذف الروشتة') }} /></span>}><ul className="space-y-1.5">{r.items.map((i, n) => <li key={n} className="flex gap-2"><Pill size={16} className="mt-1 shrink-0 text-teal" /><span><b>{i.drug}</b> <span className="text-soft">{[i.dose, i.frequency, i.duration].filter(Boolean).join('، ')}</span></span></li>)}</ul><p className="mt-2 text-[13px] text-soft"><Name of="employees" id={r.dentistId} />{r.notes && `، ${r.notes}`}</p></Panel>) : <div className="panel"><Empty icon={Pill} title="لا توجد روشتات" /></div>}</div>}
      {tab === 'invoices' && <><div className="flex flex-wrap gap-2"><Button icon={Receipt} onClick={() => openDialog('invoice', { patientId: id, dentistId: doctor })}>فاتورة جديدة</Button><Button variant="outline" icon={Printer} onClick={() => printDoc(`كشف حساب ${p.name}`, <StatementDoc patient={p} />)}>كشف حساب</Button></div><div className="panel overflow-hidden"><DataTable rows={invoices} columns={invCols} sort={['date', 'desc']} onRow={(i) => nav(`/billing/${i.id}`)} actions={(i) => <InvoiceActions inv={i} />} empty={<Empty title="لا توجد فواتير" />} /></div></>}
      {tab === 'payments' && <div className="panel overflow-hidden"><DataTable rows={pays} columns={payCols} sort={['at', 'desc']} actions={(x) => <PaymentActions pay={x} />} empty={<Empty title="لا توجد مدفوعات" />} /></div>}
      {tab === 'files' && <Files p={p} />}
    </div>
  )
}
function Files({ p }: { p: Patient }) {
  const db = useDB(), list = indexBy(db.attachments, 'patientId').get(p.id) ?? [], ref = useRef<HTMLInputElement>(null), [kind, setKind] = useState('أشعة'), [view, setView] = useState<string | null>(null), cur = byId(list, view ?? undefined)
  const add = async (fs: FileList | null) => { for (const f of fs ?? []) try { const r = await readAttachment(f); addAttachment({ patientId: p.id, name: f.name, kind, note: '', ...r }); toast(`تمت إضافة ${f.name}`) } catch (e) { toast(e instanceof Error && e.message.includes('كيلوبايت') ? e.message : `تعذّرت قراءة ${f.name}`, 'error') } if (ref.current) ref.current.value = '' }
  return (
    <div className="space-y-3">
      <Alert tone="blue">المرفقات تُحفظ مؤقتًا داخل هذا المتصفح ومساحتها محدودة. الصور تُصغَّر تلقائيًا.</Alert>
      <div className="flex flex-wrap gap-2"><Select aria-label="نوع المرفق" className="w-40" value={kind} onChange={(e) => setKind(e.target.value)} options={['أشعة', 'صورة قبل', 'صورة بعد', 'تقرير', 'موافقة مريض', 'أخرى'].map((x) => [x, x] as const)} /><input ref={ref} type="file" multiple accept="image/*,.pdf,.txt" className="sr-only" aria-label="اختيار ملف" onChange={(e) => add(e.target.files)} /><Button icon={Upload} onClick={() => ref.current?.click()}>إضافة مرفق</Button></div>
      {list.length ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{list.map((a) => <li key={a.id} className="panel overflow-hidden"><button type="button" onClick={() => (a.mime.startsWith('image/') ? setView(a.id) : toast('المعاينة متاحة للصور فقط', 'info'))} className="grid h-32 w-full place-items-center bg-canvas">{a.mime.startsWith('image/') ? <img src={a.dataUrl} alt={a.name} className="h-32 w-full object-cover" /> : <FileText size={34} className="text-faint" />}</button><div className="flex items-center justify-between gap-1 p-2"><span className="min-w-0"><b className="block truncate text-[13.5px]">{a.name}</b><span className="text-[12.5px] text-soft">{a.kind}، {fmtDate(dayOf(a.at))}</span></span><IconButton icon={Trash2} label={`حذف ${a.name}`} tone="danger" onClick={async () => { if (await confirmDialog({ title: `حذف ${a.name}؟`, confirm: 'حذف المرفق', danger: true })) run(() => removeAttachment(a.id), 'تم حذف المرفق') }} /></div></li>)}</ul> : <div className="panel"><Empty icon={Upload} title="لا توجد مرفقات" body="أضف صور الأشعة أو التقارير الخاصة بالمريض" /></div>}
      {cur && <Modal size="lg" title={cur.name} onClose={() => setView(null)}><img src={cur.dataUrl} alt={cur.name} className="mx-auto max-h-[70dvh] rounded-lg" /></Modal>}
    </div>
  )
}
