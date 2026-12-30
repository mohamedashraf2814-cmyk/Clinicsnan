import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Ban, FileDown, Pencil, Printer, ReceiptText, Undo2, Wallet } from 'lucide-react'
import type { PaymentMethod } from '../types'
import { Alert, Badge, Button, DataTable, Dl, Empty, FilterBar, PageHeader, Panel, RangePicker, SearchInput, Select, Stats, Tabs, useRange } from '../components/ui'
import { InvoiceActions, Name, PatientCell, PaymentActions, useInvoiceColumns, usePaymentColumns } from '../components/shared'
import { WhatsApp } from '../components/WhatsApp'
import { MSG } from '../lib/whatsapp'
import { DentistSelect } from '../dialogs/people'
import { useDB } from '../store/db'
import { confirmDialog, printDoc, run } from '../store/ui'
import { cancelInvoice } from '../services/billing'
import { openDialog } from '../dialogs/open'
import { exportCSV } from '../lib/files'
import { byId, inRange, indexBy, invoiceTotals, lineNet, sum } from '../lib/finance'
import { dayOf, daysBetween, fmtDate, fmtStamp, matches, money, num, today } from '../lib/format'
import { INVOICE, METHOD, METHODS } from '../lib/status'
import { InvoiceDoc, StatementDoc } from '../print/docs'

type Tab = 'invoices' | 'payments' | 'balances'
export default function Billing() {
  const db = useDB(), nav = useNavigate(), T = today(), [sp, setSp] = useSearchParams()
  const get = (k: string) => sp.get(k) ?? '', set = (k: string, v: string) => setSp((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })
  const tab = (get('tab') || 'invoices') as Tab, status = get('status'), q = get('q'), dentist = get('dentist'), method = get('method'), st = useRange(status ? 'year' : '30'), r = st.range
  const cols = useInvoiceColumns(), payCols = usePaymentColumns()
  const invoices = useMemo(() => db.invoices.filter((i) => { const t = invoiceTotals(db, i), p = byId(db.patients, i.patientId); return inRange(i.date, r) && matches(q, i.number, p?.name, p?.phone) && (!dentist || i.dentistId === dentist) && (!status || (status === 'due' ? t.remaining > 0 : status === 'overdue' ? t.remaining > 0 && i.dueDate < T : t.status === status)) }), [db, r, q, dentist, status, T])
  const pays = useMemo(() => db.payments.filter((x) => { const p = byId(db.patients, x.patientId); return inRange(dayOf(x.at), r) && matches(q, x.number, p?.name, p?.phone, byId(db.invoices, x.invoiceId)?.number) && (!method || x.method === method) && (!dentist || byId(db.invoices, x.invoiceId)?.dentistId === dentist) }), [db, r, q, method, dentist])
  const balances = useMemo(() => { const m = new Map<string, { id: string; n: number; due: number; oldest: string }>(); for (const i of db.invoices) { const rem = invoiceTotals(db, i).remaining; if (rem > 0) { const x = m.get(i.patientId) ?? { id: i.patientId, n: 0, due: 0, oldest: i.dueDate }; m.set(i.patientId, { ...x, n: x.n + 1, due: x.due + rem, oldest: i.dueDate < x.oldest ? i.dueDate : x.oldest }) } } return [...m.values()].filter((x) => matches(q, byId(db.patients, x.id)?.name, byId(db.patients, x.id)?.phone)) }, [db, q])
  const live = invoices.filter((i) => !i.cancelled).map((i) => invoiceTotals(db, i)), signed = (p: (typeof pays)[number]) => (p.kind === 'refund' ? -p.amount : p.amount)
  return (
    <div className="space-y-4">
      <PageHeader title="الفواتير والمدفوعات"><Button variant="outline" icon={FileDown} onClick={() => tab === 'payments' ? exportCSV('المدفوعات', ['الإيصال', 'المريض', 'الفاتورة', 'التاريخ', 'الطريقة', 'المبلغ'], pays.map((p) => [p.number, byId(db.patients, p.patientId)?.name ?? '', byId(db.invoices, p.invoiceId)?.number ?? '', dayOf(p.at), METHOD[p.method], signed(p)])) : tab === 'balances' ? exportCSV('الأرصدة المستحقة', ['المريض', 'الهاتف', 'عدد الفواتير', 'المستحق'], balances.map((b) => [byId(db.patients, b.id)?.name ?? '', byId(db.patients, b.id)?.phone ?? '', b.n, b.due])) : exportCSV('الفواتير', ['الرقم', 'المريض', 'الطبيب', 'التاريخ', 'الإجمالي', 'المدفوع', 'المتبقي', 'الحالة'], invoices.map((i) => { const t = invoiceTotals(db, i); return [i.number, byId(db.patients, i.patientId)?.name ?? '', byId(db.employees, i.dentistId)?.name ?? '', i.date, t.total, t.paid, t.remaining, INVOICE[t.status].label] }))}>تصدير CSV</Button><Button icon={ReceiptText} onClick={() => openDialog('invoice', {})}>فاتورة جديدة</Button></PageHeader>
      {tab !== 'balances' && <Stats items={[{ label: 'فواتير الفترة', value: num(live.length), note: money(sum(live, (t) => t.total)), tone: 'blue' }, { label: 'المدفوع منها', value: money(sum(live, (t) => t.paid)), tone: 'green' }, { label: 'المتبقي منها', value: money(sum(live, (t) => t.remaining)), tone: 'amber' }, { label: 'مدفوعات مستلمة في الفترة', value: money(sum(pays, signed)), note: `${num(pays.length)} عملية`, tone: 'teal' }]} />}
      <div className="panel overflow-hidden">
        <Tabs<Tab> value={tab} onChange={(t) => set('tab', t)} options={[['invoices', 'الفواتير'], ['payments', 'المدفوعات'], ['balances', 'الأرصدة المستحقة', balances.length]]} />
        <FilterBar><SearchInput className="w-full sm:w-64" value={q} onChange={(v) => set('q', v)} placeholder="رقم الفاتورة أو المريض" />{tab !== 'balances' && <span className="[&>select]:w-auto"><DentistSelect all="كل الأطباء" value={dentist} onChange={(v) => set('dentist', v)} /></span>}
          {tab === 'invoices' && <Select aria-label="الحالة" placeholder="كل الحالات" value={status} onChange={(e) => set('status', e.target.value)} options={[['paid', 'مدفوعة'], ['partial', 'مدفوعة جزئيًا'], ['unpaid', 'غير مدفوعة'], ['due', 'عليها مبالغ مستحقة'], ['overdue', 'تجاوزت الاستحقاق'], ['cancelled', 'ملغاة']]} />}
          {tab === 'payments' && <Select aria-label="الطريقة" placeholder="كل الطرق" value={method} onChange={(e) => set('method', e.target.value)} options={METHODS.map((m) => [m, METHOD[m as PaymentMethod]] as const)} />}{tab !== 'balances' && <RangePicker state={st} />}</FilterBar>
        {tab === 'invoices' && <DataTable rows={invoices} columns={cols} sort={['date', 'desc']} onRow={(i) => nav(`/billing/${i.id}`)} actions={(i) => <InvoiceActions inv={i} />} empty={<Empty icon={ReceiptText} title="لا توجد فواتير مطابقة" body="وسّع الفترة أو غيّر التصفية" />} />}
        {tab === 'payments' && <DataTable rows={pays} columns={payCols} sort={['at', 'desc']} onRow={(p) => nav(`/billing/${p.invoiceId}`)} actions={(p) => <PaymentActions pay={p} />} empty={<Empty icon={Wallet} title="لا توجد مدفوعات مطابقة" />} />}
        {tab === 'balances' && <DataTable rows={balances} sort={['due', 'desc']} onRow={(b) => nav(`/patients/${b.id}?tab=invoices`)} empty={<Empty title="لا توجد مبالغ مستحقة" />} columns={[{ key: 'p', header: 'المريض', cell: (b) => <PatientCell id={b.id} /> }, { key: 'ph', header: 'الهاتف', cell: (b) => <bdi dir="ltr">{byId(db.patients, b.id)?.phone}</bdi> }, { key: 'n', header: 'فواتير مفتوحة', sort: (b) => b.n, cell: (b) => num(b.n) }, { key: 'o', header: 'أقدم استحقاق', sort: (b) => b.oldest, cell: (b) => <span className={b.oldest < T ? 'font-medium text-[#a32016]' : ''}>{fmtDate(b.oldest)}{b.oldest < T && ` (متأخر ${daysBetween(b.oldest, T)} يوم)`}</span> }, { key: 'due', header: 'المستحق', end: true, sort: (b) => b.due, cell: (b) => <b>{money(b.due)}</b> }]} actions={(b) => <><WhatsApp icon label="تذكير بالمستحق" patientId={b.id} kind="due" refId={b.id} text={() => MSG.due(db, b.id)} /><Button size="sm" variant="outline" icon={Printer} onClick={() => { const p = byId(db.patients, b.id); if (p) printDoc(`كشف حساب ${p.name}`, <StatementDoc patient={p} />) }}>كشف حساب</Button></>} foot={<tr><td className="cell" colSpan={4}>الإجمالي</td><td className="cell text-end">{money(sum(balances, (b) => b.due))}</td><td /></tr>} />}
      </div>
    </div>
  )
}

export function InvoicePage() {
  const { id = '' } = useParams(), db = useDB(), nav = useNavigate(), inv = byId(db.invoices, id), payCols = usePaymentColumns(false).filter((c) => c.key !== 'i')
  if (!inv) return <Empty title="الفاتورة غير موجودة" action={<Button onClick={() => nav('/billing')}>كل الفواتير</Button>} />
  const t = invoiceTotals(db, inv), pays = indexBy(db.payments, 'invoiceId').get(id) ?? [], locked = byId(db.shifts, inv.shiftId)?.status === 'closed', plan = byId(db.plans, inv.planId)
  return (
    <div className="space-y-4">
      <nav aria-label="مسار الصفحة" className="text-[13.5px] text-soft"><Link to="/billing" className="hover:text-brand">الفواتير والمدفوعات</Link> / <bdi className="text-ink">{inv.number}</bdi></nav>
      <PageHeader title={`فاتورة ${inv.number}`} sub={<><Link to={`/patients/${inv.patientId}`} className="font-medium text-brand hover:underline"><Name of="patients" id={inv.patientId} /></Link>، <Name of="employees" id={inv.dentistId} /></>}>
        {t.remaining > 0 && <Button icon={Wallet} onClick={() => openDialog('payment', { invoiceId: id })}>تسجيل دفعة</Button>}{!inv.cancelled && <WhatsApp label="إرسال واتساب" patientId={inv.patientId} kind="invoice" refId={id} text={() => MSG.invoice(db, inv)} />}<Button variant="outline" icon={Printer} onClick={() => printDoc(inv.number, <InvoiceDoc inv={inv} />)}>طباعة</Button>
        {t.paid > 0 && <Button variant="outline" icon={Undo2} onClick={() => openDialog('refund', { invoiceId: id })}>استرداد</Button>}{!locked && !inv.cancelled && <Button variant="outline" icon={Pencil} onClick={() => openDialog('invoice', { id })}>تعديل</Button>}{!locked && !inv.cancelled && <Button variant="softDanger" icon={Ban} onClick={async () => { if (await confirmDialog({ title: `إلغاء ${inv.number}؟`, body: 'تبقى الفاتورة في السجل كملغاة ولا تُحسب في الإيرادات.', confirm: 'إلغاء الفاتورة', danger: true })) run(() => cancelInvoice(id), 'تم إلغاء الفاتورة') }}>إلغاء</Button>}</PageHeader>
      {locked && !inv.cancelled && <Alert tone="blue">الفاتورة صدرت في وردية مغلقة، لذلك لا يمكن تعديل بنودها. ما زال بإمكانك تسجيل الدفعات والاستردادات.</Alert>}
      <Stats items={[{ label: 'الإجمالي', value: money(t.total), tone: 'blue' }, { label: 'المدفوع', value: money(t.paid), tone: 'green' }, { label: 'المتبقي', value: money(t.remaining), tone: t.remaining ? 'amber' : 'green' }, { label: 'الحالة', value: <Badge meta={INVOICE[t.status]} />, note: `الاستحقاق ${fmtDate(inv.dueDate)}` }]} />
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <Panel flush title="البنود"><DataTable rows={inv.items} pageSize={30} empty={null} columns={[{ key: 'n', header: 'البند', cell: (i) => <><b className="font-medium">{i.name}</b>{!!i.teeth.length && <span className="tnum ms-2 text-[13px] text-soft">سن <bdi dir="ltr">{i.teeth.join(' ، ')}</bdi></span>}</> }, { key: 'p', header: 'السعر', end: true, cell: (i) => money(i.price) }, { key: 'q', header: 'الكمية', end: true, cell: (i) => num(i.qty) }, { key: 'd', header: 'الخصم', end: true, cell: (i) => money(i.discount) }, { key: 't', header: 'الصافي', end: true, cell: (i) => <b>{money(lineNet(i))}</b> }]} /></Panel>
        <Panel title="الحساب"><Dl rows={[['المجموع', money(t.subtotal)], ['الخصم', money(t.discount)], inv.taxRate > 0 && [`ضريبة ${inv.taxRate}%`, money(t.tax)], ['الإجمالي', <b className="text-[17px]">{money(t.total)}</b>], ['التاريخ', fmtStamp(inv.createdAt)], plan && ['خطة العلاج', <Link className="text-brand" to={`/plans/${plan.id}`}>{plan.number}</Link>], inv.shiftId && ['الوردية', byId(db.shifts, inv.shiftId)?.number], inv.notes && ['ملاحظات', inv.notes]]} /></Panel>
      </div>
      <Panel flush title="سجل المدفوعات"><DataTable rows={pays} columns={payCols} sort={['at', 'desc']} actions={(p) => <PaymentActions pay={p} />} empty={<Empty icon={Wallet} title="لا توجد مدفوعات بعد" action={t.remaining > 0 && <Button onClick={() => openDialog('payment', { invoiceId: id })}>تسجيل أول دفعة</Button>} />} /></Panel>
    </div>
  )
}
