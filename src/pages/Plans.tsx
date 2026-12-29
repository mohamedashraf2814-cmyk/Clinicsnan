import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, Circle, Pencil, Plus, Printer, Receipt, Trash2 } from 'lucide-react'
import type { PlanStatus, TreatmentPlan } from '../types'
import { Badge, Button, DataTable, Dl, Empty, FilterBar, IconButton, PageHeader, Panel, Progress, SearchInput, Select, Stats, cx } from '../components/ui'
import { Name, PatientCell, useInvoiceColumns, InvoiceActions } from '../components/shared'
import { DentistSelect } from '../dialogs/people'
import { useCurrentUser, useDB } from '../store/db'
import { confirmDialog, printDoc, run, toast } from '../store/ui'
import { deletePlan, invoicePlanItems, setPlanStatus, toggleItemDone } from '../services/clinical'
import { openDialog } from '../dialogs/open'
import { canOpen } from '../nav'
import { byId, indexBy, isInvoiced, planItemNet, planTotals } from '../lib/finance'
import { fmtDate, matches, money, num } from '../lib/format'
import { PLAN, PRIORITY } from '../lib/status'
import { PlanDoc } from '../print/docs'

const time = (m: number) => (m < 60 ? `${m} دقيقة` : `${num(m / 60)} ساعة`)
export default function Plans() {
  const db = useDB(), nav = useNavigate(), user = useCurrentUser(), [q, setQ] = useState(''), [status, setS] = useState(''), [dentist, setD] = useState(user.role === 'dentist' ? user.id : '')
  const rows = useMemo(() => db.plans.filter((p) => matches(q, p.title, p.number, byId(db.patients, p.patientId)?.name) && (!status || p.status === status) && (!dentist || p.dentistId === dentist)), [db, q, status, dentist])
  const live = db.plans.filter((p) => ['approved', 'in_progress'].includes(p.status)), wait = db.plans.filter((p) => ['proposed', 'awaiting'].includes(p.status)), T = (p: TreatmentPlan) => planTotals(db, p)
  return (
    <div className="space-y-4">
      <PageHeader title="خطط العلاج"><Button icon={Plus} onClick={() => openDialog('plan', {})}>خطة جديدة</Button></PageHeader>
      <Stats items={[{ label: 'خطط جارية', value: num(live.length), tone: 'teal' }, { label: 'بانتظار قرار المريض', value: num(wait.length), tone: 'amber', note: `بقيمة ${money(wait.reduce((a, p) => a + T(p).net, 0))}` }, { label: 'قيمة الخطط الجارية', value: money(live.reduce((a, p) => a + T(p).net, 0)) }, { label: 'المتبقي تحصيله منها', value: money(live.reduce((a, p) => a + T(p).remaining, 0)) }]} />
      <div className="panel overflow-hidden"><FilterBar><SearchInput className="w-full sm:w-64" value={q} onChange={setQ} placeholder="مريض أو عنوان خطة" /><Select aria-label="الحالة" placeholder="كل الحالات" value={status} onChange={(e) => setS(e.target.value)} options={(Object.keys(PLAN) as PlanStatus[]).map((k) => [k, PLAN[k].label] as const)} /><span className="[&>select]:w-auto"><DentistSelect all="كل الأطباء" value={dentist} onChange={setD} /></span></FilterBar>
        <DataTable rows={rows} sort={['d', 'desc']} onRow={(p) => nav(`/plans/${p.id}`)} empty={<Empty title="لا توجد خطط مطابقة" action={<Button onClick={() => openDialog('plan', {})}>خطة جديدة</Button>} />} columns={[
          { key: 'p', header: 'المريض', cell: (p) => <PatientCell id={p.patientId} /> }, { key: 't', header: 'الخطة', sort: (p) => p.title, cell: (p) => <><b className="block font-medium">{p.title}</b><span className="text-[12.5px] text-faint">{p.number}</span></> }, { key: 'dr', header: 'الطبيب', cell: (p) => <Name of="employees" id={p.dentistId} /> }, { key: 'd', header: 'التاريخ', sort: (p) => p.createdAt + p.number, cell: (p) => fmtDate(p.createdAt) },
          { key: 'pr', header: 'التقدم', sort: (p) => T(p).progress, cell: (p) => <span className="block w-28"><Progress label="التقدم" value={T(p).progress} /><span className="tnum text-[12.5px] text-soft">{T(p).done} من {p.items.length}</span></span> }, { key: 'n', header: 'الصافي', end: true, sort: (p) => T(p).net, cell: (p) => money(T(p).net) }, { key: 'r', header: 'المتبقي', end: true, sort: (p) => T(p).remaining, cell: (p) => money(T(p).remaining) }, { key: 's', header: 'الحالة', cell: (p) => <Badge meta={PLAN[p.status]} /> },
        ]} /></div>
    </div>
  )
}
export function PlanPage() {
  const { id = '' } = useParams(), db = useDB(), nav = useNavigate(), user = useCurrentUser(), p = byId(db.plans, id), [sel, setSel] = useState<string[]>([]), cols = useInvoiceColumns(false)
  if (!p) return <Empty title="الخطة غير موجودة" action={<Button onClick={() => nav('/plans')}>كل الخطط</Button>} />
  const t = planTotals(db, p), inv = indexBy(db.invoices, 'planId').get(id) ?? [], open = p.items.filter((i) => !isInvoiced(db, i)), pick = sel.filter((s) => open.some((o) => o.id === s)), fin = canOpen(user.role, '/billing'), dead = p.status === 'cancelled'
  const bill = (ids: string[]) => { const r = run(() => invoicePlanItems(id, ids), 'تم إصدار الفاتورة'); if (r) { setSel([]); if (fin) openDialog('payment', { invoiceId: r }) } }
  return (
    <div className="space-y-4">
      <nav aria-label="مسار الصفحة" className="text-[13.5px] text-soft"><Link to="/plans" className="hover:text-brand">خطط العلاج</Link> / <span className="text-ink">{p.number}</span></nav>
      <PageHeader title={p.title} sub={<><Link to={`/patients/${p.patientId}`} className="font-medium text-brand hover:underline"><Name of="patients" id={p.patientId} /></Link>، <Name of="employees" id={p.dentistId} />، {fmtDate(p.createdAt)}</>}>
        <Select aria-label="حالة الخطة" className="w-auto" value={p.status} onChange={(e) => run(() => setPlanStatus(id, e.target.value as PlanStatus), 'تم تحديث حالة الخطة')} options={(Object.keys(PLAN) as PlanStatus[]).map((k) => [k, PLAN[k].label] as const)} /><Button variant="outline" icon={Printer} onClick={() => printDoc(p.number, <PlanDoc plan={p} />)}>طباعة</Button><Button variant="outline" icon={Pencil} onClick={() => openDialog('plan', { id })}>تعديل</Button><IconButton icon={Trash2} label="حذف الخطة" tone="danger" onClick={async () => { if (await confirmDialog({ title: `حذف ${p.title}؟`, confirm: 'حذف الخطة', danger: true })) run(() => { deletePlan(id); nav('/plans') }, 'تم حذف الخطة') }} /></PageHeader>
      <section className="panel p-4"><div className="mb-2 flex items-baseline justify-between"><b>نُفّذ {t.done} من {p.items.length} إجراءات</b><span className="tnum text-[22px] font-bold">{t.progress}%</span></div><Progress value={t.progress} label="تقدم الخطة" /></section>
      <Stats cols={5} items={[{ label: 'التكلفة', value: money(t.total) }, { label: 'الخصم', value: money(t.discount) }, { label: 'الصافي', value: money(t.net), tone: 'blue' }, { label: 'المدفوع', value: money(t.paid), tone: 'green' }, { label: 'المتبقي', value: money(t.remaining), tone: t.remaining ? 'amber' : 'green' }]} />
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel flush title="الإجراءات" action={!!open.length && !dead && <span className="flex flex-wrap gap-2">{!!pick.length && <Button size="sm" icon={Receipt} onClick={() => bill(pick)}>فوترة المختار ({pick.length})</Button>}<Button size="sm" variant="outline" onClick={() => bill(open.map((o) => o.id))}>فوترة كل المتبقي</Button></span>}>
          <ul className="divide-y border-t">{p.items.map((i) => { const billed = isInvoiced(db, i); return <li key={i.id} className="flex items-start gap-3 px-4 py-3">
            {!billed && !dead ? <input type="checkbox" aria-label={`اختيار ${i.name} للفوترة`} checked={sel.includes(i.id)} onChange={(e) => setSel(e.target.checked ? [...sel, i.id] : sel.filter((s) => s !== i.id))} className="mt-1 size-4.5 accent-brand" /> : <span className="w-4.5" />}
            <div className="min-w-0 flex-1"><b className={cx('font-medium', i.done && 'text-soft')}>{i.name}</b>{!!i.teeth.length && <span className="tnum ms-2 rounded bg-canvas px-1.5 py-0.5 text-[13px]"><bdi dir="ltr">{i.teeth.join(' ، ')}</bdi></span>}<p className="text-[13px] text-soft">{[i.description, time(i.minutes * i.qty), i.qty > 1 && `${i.qty} وحدات`].filter(Boolean).join('، ')}</p>{billed && <Link to={`/billing/${i.invoiceId}`} className="text-[13px] text-brand hover:underline"><bdi>{byId(db.invoices, i.invoiceId)?.number}</bdi></Link>}</div>
            <div className="text-end"><b className="tnum block">{money(planItemNet(i))}</b><button type="button" disabled={dead} onClick={() => { const r = run(() => toggleItemDone(id, i.id)); if (r) toast(r.marked.length ? `تم التنفيذ، وتحدّث مخطط السن ${r.marked.join('، ')}` : i.done ? 'أُعيد الإجراء إلى غير منفّذ' : 'تم تنفيذ الإجراء') }} className={cx('mt-1 inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium', i.done ? 'bg-[#e2f4e7] text-[#1d6636]' : 'border border-[#cbd5e1] hover:bg-tint')}>{i.done ? <CheckCircle2 size={15} /> : <Circle size={15} />}{i.done ? 'تم التنفيذ' : 'تعليم كمنفّذ'}</button></div>
          </li> })}</ul>
        </Panel>
        <Panel title="تفاصيل"><Dl rows={[['الأولوية', <Badge meta={PRIORITY[p.priority]} />], ['المدة المتوقعة', time(t.minutes)], ['مفوتر حتى الآن', money(t.invoiced)], ['ملاحظات', p.notes || '—']]} /></Panel>
      </div>
      {!!inv.length && <Panel flush title="فواتير الخطة"><DataTable rows={inv} columns={cols} onRow={fin ? (i) => nav(`/billing/${i.id}`) : undefined} actions={fin ? (i) => <InvoiceActions inv={i} /> : undefined} empty={null} /></Panel>}
    </div>
  )
}
