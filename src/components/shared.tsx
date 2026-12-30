import { Link } from 'react-router-dom'
import { Printer, Undo2, Wallet } from 'lucide-react'
import type { Appointment, ID, Invoice, Payment } from '../types'
import { useDB } from '../store/db'
import { printDoc } from '../store/ui'
import { byId, invoiceTotals } from '../lib/finance'
import { fmtStamp, fmtTime, fromMin, money, relDay, toMin } from '../lib/format'
import { APPT, INVOICE, METHOD } from '../lib/status'
import { openDialog } from '../dialogs/open'
import { InvoiceDoc, ReceiptDoc } from '../print/docs'
import { MSG } from '../lib/whatsapp'
import { WhatsApp } from './WhatsApp'
import { Avatar, Badge, IconButton, cx, type Column } from './ui'

export const PatientCell = ({ id, link }: { id: ID; link?: boolean }) => {
  const p = byId(useDB().patients, id)
  if (!p) return <>—</>
  const body = <span className="flex items-center gap-2.5"><Avatar name={p.name} size={32} /><span className="min-w-0"><span className="block font-medium">{p.name}</span><span className="tnum block text-[12.5px] text-faint">{p.number}</span></span></span>
  return link ? <Link to={`/patients/${id}`} className="hover:text-brand">{body}</Link> : body
}
export const Name = ({ of, id }: { of: 'patients' | 'employees' | 'rooms'; id?: ID }) => { const db = useDB(); return <>{(of === 'rooms' ? byId(db.settings.rooms, id) : byId<{ id: ID; name: string }>(db[of], id))?.name ?? '—'}</> }
export const timeSpan = (a: Pick<Appointment, 'start' | 'duration'>) => `${fmtTime(a.start)} – ${fmtTime(fromMin(toMin(a.start) + a.duration))}`

export const apptColumns = (opts: { patient?: boolean; date?: boolean } = { patient: true, date: true }): Column<Appointment>[] => [
  ...(opts.patient ? [{ key: 'p', header: 'المريض', cell: (a) => <PatientCell id={a.patientId} /> } satisfies Column<Appointment>] : []),
  { key: 'when', header: 'الموعد', sort: (a) => a.date + a.start, cell: (a) => <span className="tnum">{opts.date && <span className="block font-medium">{relDay(a.date)}</span>}<span className={cx(opts.date && 'text-[13px] text-soft')}>{timeSpan(a)}</span></span> },
  { key: 'd', header: 'الطبيب', cell: (a) => <Name of="employees" id={a.dentistId} /> },
  { key: 'r', header: 'الغرفة', cell: (a) => <Name of="rooms" id={a.roomId} /> },
  { key: 't', header: 'النوع', cell: (a) => a.type },
  { key: 's', header: 'الحالة', sort: (a) => APPT[a.status].label, cell: (a) => <Badge meta={APPT[a.status]} /> },
]
export const useInvoiceColumns = (patient = true): Column<Invoice>[] => {
  const db = useDB(), t = (i: Invoice) => invoiceTotals(db, i)
  return [
    { key: 'n', header: 'الفاتورة', sort: (i) => i.number, cell: (i) => <bdi className="tnum font-medium">{i.number}</bdi> },
    ...(patient ? [{ key: 'p', header: 'المريض', sort: (i) => byId(db.patients, i.patientId)?.name ?? '', cell: (i) => <PatientCell id={i.patientId} /> } satisfies Column<Invoice>] : []),
    { key: 'dr', header: 'الطبيب', cell: (i) => <Name of="employees" id={i.dentistId} /> },
    { key: 'date', header: 'التاريخ', sort: (i) => i.createdAt, cell: (i) => relDay(i.date) },
    { key: 'total', header: 'الإجمالي', end: true, sort: (i) => t(i).total, cell: (i) => money(t(i).total) },
    { key: 'rem', header: 'المتبقي', end: true, sort: (i) => t(i).remaining, cell: (i) => <span className={t(i).remaining > 0 ? 'font-semibold text-[#a32016]' : 'text-soft'}>{money(t(i).remaining)}</span> },
    { key: 's', header: 'الحالة', sort: (i) => INVOICE[t(i).status].label, cell: (i) => <Badge meta={INVOICE[t(i).status]} /> },
  ]
}
export const InvoiceActions = ({ inv }: { inv: Invoice }) => {
  const db = useDB(), t = invoiceTotals(db, inv)
  return <>{!inv.cancelled && <WhatsApp icon label="إرسال الفاتورة" patientId={inv.patientId} kind="invoice" refId={inv.id} text={() => MSG.invoice(db, inv)} />}{t.remaining > 0 && <IconButton icon={Wallet} label="تسجيل دفعة" onClick={() => openDialog('payment', { invoiceId: inv.id })} />}{t.paid > 0 && !inv.cancelled && <IconButton icon={Undo2} label="استرداد" onClick={() => openDialog('refund', { invoiceId: inv.id })} />}<IconButton icon={Printer} label="طباعة الفاتورة" onClick={() => printDoc(inv.number, <InvoiceDoc inv={inv} />)} /></>
}
export const usePaymentColumns = (patient = true): Column<Payment>[] => {
  const db = useDB()
  return [
    { key: 'n', header: 'الإيصال', sort: (p) => p.number, cell: (p) => <span className="tnum font-medium">{p.number}</span> },
    ...(patient ? [{ key: 'p', header: 'المريض', cell: (p) => <PatientCell id={p.patientId} /> } satisfies Column<Payment>] : []),
    { key: 'i', header: 'الفاتورة', cell: (p) => <Link className="tnum text-brand hover:underline" onClick={(e) => e.stopPropagation()} to={`/billing/${p.invoiceId}`}><bdi>{byId(db.invoices, p.invoiceId)?.number}</bdi></Link> },
    { key: 'at', header: 'الوقت', sort: (p) => p.at, cell: (p) => fmtStamp(p.at) },
    { key: 'm', header: 'الطريقة', sort: (p) => METHOD[p.method], cell: (p) => METHOD[p.method] },
    { key: 'a', header: 'المبلغ', end: true, sort: (p) => (p.kind === 'refund' ? -p.amount : p.amount), cell: (p) => <b className={p.kind === 'refund' ? 'text-[#a32016]' : ''}>{money(p.kind === 'refund' ? -p.amount : p.amount)}</b> },
  ]
}
export const PaymentActions = ({ pay }: { pay: Payment }) => { const db = useDB(); return <><WhatsApp icon label="إرسال الإيصال" patientId={pay.patientId} kind="payment" refId={pay.id} text={() => MSG.payment(db, pay)} /><IconButton icon={Printer} label="طباعة الإيصال" onClick={() => printDoc(pay.number, <ReceiptDoc pay={pay} />)} /></> }
