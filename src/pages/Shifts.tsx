import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, BadgeCheck, Clock4, LockKeyhole, Printer, ReceiptText, Wallet } from 'lucide-react'
import type { Shift, ShiftTransaction, TxCategory } from '../types'
import { Alert, Badge, Button, DataTable, Dl, Empty, FilterBar, FormModal, Field, PageHeader, Panel, RangePicker, Select, Stats, Textarea, useRange } from '../components/ui'
import { Name } from '../components/shared'
import { CashMath } from '../dialogs/finance'
import { useDB } from '../store/db'
import { printDoc, run } from '../store/ui'
import { canReviewShifts, openShifts, reviewShift } from '../services/billing'
import { openDialog } from '../dialogs/open'
import { byId, inRange, shiftSummary } from '../lib/finance'
import { dayOf, fmtDate, fmtStamp, fmtTime, money, num, timeOf } from '../lib/format'
import { METHOD, METHODS, SHIFT, TX } from '../lib/status'
import { ShiftDoc } from '../print/docs'

export const Diff = ({ v }: { v?: number }) => v === undefined ? <span className="text-faint">—</span> : v === 0 ? <span className="text-[#1d6636]">مطابق</span> : <b className="text-[#a32016]">{v < 0 ? 'عجز' : 'زيادة'} {money(Math.abs(v))}</b>
export default function Shifts() {
  const db = useDB(), nav = useNavigate(), st = useRange('30'), [emp, setE] = useState(''), [status, setS] = useState(''), open = openShifts(db)
  const rows = useMemo(() => db.shifts.filter((s) => inRange(dayOf(s.openedAt), st.range) && (!emp || s.employeeId === emp) && (!status || (status === 'diff' ? !!shiftSummary(db, s).difference : status === 'review' ? s.status === 'closed' && !s.reviewedAt : s.status === status))), [db, st.range, emp, status])
  const free = db.settings.registers.some((r) => !open.some((o) => o.register === r))
  return (
    <div className="space-y-4">
      <PageHeader title="الورديات" sub="لكل خزينة وردية واحدة مفتوحة في نفس الوقت">{free && <Button icon={Clock4} onClick={() => openDialog('openShift', {})}>فتح وردية</Button>}</PageHeader>
      {open.length ? open.map((s) => { const x = shiftSummary(db, s); return (
        <section key={s.id} className="overflow-hidden rounded-2xl bg-navy text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="flex items-center gap-2 text-[#a9bfd8]"><span className="size-2 rounded-full bg-aqua" />{s.number}&rlm;، {s.register}، {s.name}</p><p className="mt-1 text-[32px] leading-tight font-bold">{money(x.expected)}</p><p className="text-[#a9bfd8]">النقدية المتوقعة الآن، فُتحت {fmtTime(timeOf(s.openedAt))} بواسطة <Name of="employees" id={s.employeeId} /></p></div>
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => nav(`/shifts/${s.id}`)}>تفاصيل الوردية</Button><Button variant="teal" icon={LockKeyhole} onClick={() => openDialog('closeShift', { id: s.id })}>إغلاق الوردية</Button></div></div>
          <dl className="grid grid-cols-2 gap-px bg-white/12 sm:grid-cols-3 lg:grid-cols-6">{([['افتتاحي', s.openingCash], ['نقدي محصّل', x.cashReceived], ['بطاقات', x.methods.card], ['محافظ', x.methods.wallet], ['تحويلات', x.methods.bank], ['مصروفات', x.expenses]] as const).map(([l, v]) => <div key={l} className="bg-navy-2 px-4 py-3"><dt className="text-[13px] text-[#a9bfd8]">{l}</dt><dd className="text-[17px] font-semibold">{money(v)}</dd></div>)}</dl>
        </section>) }) : <div className="panel"><Empty icon={Clock4} title="لا توجد وردية مفتوحة" body="المدفوعات والمصروفات النقدية تحتاج وردية مفتوحة" action={<Button onClick={() => openDialog('openShift', {})}>فتح وردية</Button>} /></div>}
      <Panel flush title="سجل الورديات"><FilterBar><Select aria-label="الموظف" placeholder="كل الموظفين" value={emp} onChange={(e) => setE(e.target.value)} options={db.employees.filter((e) => db.shifts.some((s) => s.employeeId === e.id)).map((e) => [e.id, e.name] as const)} /><Select aria-label="الحالة" placeholder="كل الحالات" value={status} onChange={(e) => setS(e.target.value)} options={[['open', 'مفتوحة'], ['closed', 'مغلقة'], ['diff', 'بها فرق نقدية'], ['review', 'بانتظار المراجعة']]} /><RangePicker state={st} /></FilterBar>
        <DataTable<Shift> rows={rows} sort={['o', 'desc']} onRow={(s) => nav(`/shifts/${s.id}`)} empty={<Empty title="لا توجد ورديات مطابقة" />} columns={[
          { key: 'n', header: 'الوردية', cell: (s) => <><b className="tnum block font-medium">{s.number}</b><span className="text-[13px] font-normal text-soft">{s.name}</span></> }, { key: 'o', header: 'الفتح', sort: (s) => s.openedAt, cell: (s) => <>{fmtDate(dayOf(s.openedAt))}<span className="block text-[13px] text-soft">{fmtTime(timeOf(s.openedAt))}{s.closedAt && ` – ${fmtTime(timeOf(s.closedAt))}`}</span></> }, { key: 'e', header: 'الموظف', cell: (s) => <Name of="employees" id={s.employeeId} /> }, { key: 'c', header: 'التحصيل', end: true, sort: (s) => shiftSummary(db, s).collections, cell: (s) => money(shiftSummary(db, s).collections) }, { key: 'x', header: 'المتوقع', end: true, cell: (s) => money(shiftSummary(db, s).expected) }, { key: 'd', header: 'الفرق', end: true, sort: (s) => Math.abs(shiftSummary(db, s).difference ?? 0), cell: (s) => <Diff v={shiftSummary(db, s).difference} /> }, { key: 's', header: 'الحالة', cell: (s) => <span className="inline-flex flex-wrap gap-1"><Badge meta={SHIFT[s.status]} />{s.status === 'closed' && !s.reviewedAt && <Badge meta={{ label: 'لم تُراجع', tone: 'amber' }} />}</span> },
        ]} /></Panel>
    </div>
  )
}
export function ShiftPage() {
  const { id = '' } = useParams(), db = useDB(), nav = useNavigate(), s = byId(db.shifts, id), [cat, setC] = useState(''), [m, setM] = useState(''), [rev, setRev] = useState<string | null>(null)
  if (!s) return <Empty title="الوردية غير موجودة" action={<Button onClick={() => nav('/shifts')}>كل الورديات</Button>} />
  const x = shiftSummary(db, s), txs = x.txs.filter((t) => (!cat || t.category === cat) && (!m || t.method === m)), open = s.status === 'open'
  return (
    <div className="space-y-4">
      <nav aria-label="مسار الصفحة" className="text-[13.5px] text-soft"><Link to="/shifts" className="hover:text-brand">الورديات</Link> / <span className="text-ink">{s.number}</span></nav>
      <PageHeader title={`وردية ${s.number}`} sub={<span className="inline-flex flex-wrap items-center gap-2"><Badge meta={SHIFT[s.status]} />{s.register}، {s.name}، <Name of="employees" id={s.employeeId} /></span>}>
        {open && <><Button variant="outline" icon={ArrowDownRight} onClick={() => openDialog('movement', { shiftId: id, direction: 'in' })}>وارد</Button><Button variant="outline" icon={ArrowUpRight} onClick={() => openDialog('movement', { shiftId: id, direction: 'out' })}>منصرف</Button><Button variant="outline" icon={Wallet} onClick={() => openDialog('expense', {})}>مصروف</Button><Button variant="teal" icon={LockKeyhole} onClick={() => openDialog('closeShift', { id })}>إغلاق الوردية</Button></>}
        {!open && !s.reviewedAt && canReviewShifts() && <Button icon={BadgeCheck} onClick={() => setRev('')}>مراجعة الوردية</Button>}<Button variant="outline" icon={Printer} onClick={() => printDoc(`تقرير ${s.number}`, <ShiftDoc shift={s} />)}>تقرير الوردية</Button></PageHeader>
      {!!x.difference && <Alert tone="red"><b>يوجد {x.difference < 0 ? 'عجز' : 'زيادة'} قدره {money(Math.abs(x.difference))}.</b> {s.closingNotes}</Alert>}
      <Stats items={[{ label: 'إجمالي المبيعات', value: money(x.sales), tone: 'blue', note: 'فواتير صدرت أثناء الوردية' }, { label: 'إجمالي التحصيل', value: money(x.collections), tone: 'teal' }, { label: 'المصروفات', value: money(x.expenses), tone: 'red' }, { label: 'الاستردادات', value: money(x.refunds), tone: 'amber' }]} />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Panel><CashMath openingCash={s.openingCash} s={x} />{!open && <Dl className="mt-2" rows={[['النقدية الفعلية', money(s.countedCash ?? 0)], ['الفرق', <Diff v={x.difference} />]]} />}</Panel>
        <Panel title="التحصيل حسب الطريقة"><Dl rows={METHODS.map((k) => [METHOD[k], money(x.methods[k])] as const)} /></Panel>
        <Panel title="بيانات الوردية"><Dl rows={[['الفتح', fmtStamp(s.openedAt)], ['الإغلاق', fmtStamp(s.closedAt)], !open && ['مسؤول الإغلاق', <Name of="employees" id={s.closedBy} />], ['المراجعة', s.reviewedAt ? <><Name of="employees" id={s.reviewedBy} />{s.reviewNote && `: ${s.reviewNote}`}</> : 'لم تُراجع'], s.notes && ['ملاحظات الفتح', s.notes], s.closingNotes && ['ملاحظات الإغلاق', s.closingNotes]]} /></Panel>
      </div>
      <Panel flush title="الحركات المالية" action={<span className="text-[13px] text-soft">{num(txs.length)} حركة{!open && '، للقراءة فقط'}</span>}><FilterBar><Select aria-label="النوع" placeholder="كل الأنواع" value={cat} onChange={(e) => setC(e.target.value)} options={(Object.keys(TX) as TxCategory[]).map((k) => [k, TX[k]] as const)} /><Select aria-label="الطريقة" placeholder="كل الطرق" value={m} onChange={(e) => setM(e.target.value)} options={METHODS.map((k) => [k, METHOD[k]] as const)} /></FilterBar><TxTable txs={txs} /></Panel>
      {rev !== null && <FormModal size="sm" title={`مراجعة ${s.number}`} submit="اعتماد المراجعة" onClose={() => setRev(null)} onSubmit={() => run(() => { reviewShift(id, rev); setRev(null) }, 'تمت مراجعة الوردية')}><p>فرق النقدية: <Diff v={x.difference} /></p><Field label="ملاحظات المدير"><Textarea value={rev} onChange={(e) => setRev(e.target.value)} /></Field></FormModal>}
    </div>
  )
}
export function TxTable({ txs }: { txs: ShiftTransaction[] }) {
  const db = useDB()
  return <DataTable rows={txs} sort={['at', 'desc']} pageSize={15} empty={<Empty icon={ReceiptText} title="لا توجد حركات" />} columns={[
    { key: 'd', header: 'البيان', cell: (t) => <span className="font-medium">{t.description}</span> }, { key: 'n', header: 'الرقم', cell: (t) => <span className="tnum text-soft">{t.number}</span> }, { key: 'at', header: 'الوقت', sort: (t) => t.at, cell: (t) => fmtStamp(t.at) }, { key: 'c', header: 'النوع', cell: (t) => TX[t.category] }, { key: 'm', header: 'الطريقة', cell: (t) => METHOD[t.method] }, { key: 'e', header: 'الموظف', cell: (t) => <Name of="employees" id={t.employeeId} /> },
    { key: 'i', header: 'الفاتورة', cell: (t) => t.invoiceId ? <Link to={`/billing/${t.invoiceId}`} className="tnum text-brand hover:underline"><bdi>{byId(db.invoices, t.invoiceId)?.number}</bdi></Link> : '—' }, { key: 'a', header: 'المبلغ', end: true, sort: (t) => (t.direction === 'in' ? t.amount : -t.amount), cell: (t) => <b className={t.direction === 'in' ? 'text-[#1d6636]' : 'text-[#a32016]'}>{money(t.direction === 'in' ? t.amount : -t.amount)}</b> },
  ]} />
}
