import type { ReactNode } from 'react'
import type { DentalToothCondition, Invoice, Patient, Payment, Prescription, Shift, TreatmentPlan } from '../types'
import { byId, indexBy, invoiceTotals, lineNet, patientBalance, planTotals, shiftSummary } from '../lib/finance'
import { ageOf, dayOf, fmtAge, fmtDate, fmtStamp, fmtTime, money, num, timeOf } from '../lib/format'
import { CONDITION, type Dentition } from '../lib/dental'
import { INVOICE, METHOD, PLAN, TX } from '../lib/status'
import { getDB } from '../store/db'
import { ChartView } from '../components/Odontogram'
import { Mark } from '../components/Mark'

export function Doc({ title, meta, children }: { title: string; meta?: ReactNode; children: ReactNode }) {
  const s = getDB().settings
  return (
    <article className="doc" dir="rtl">
      <header className="mb-5 flex items-start justify-between gap-6 border-b-2 border-[#0b2545] pb-4">
        <div className="flex items-center gap-3">{s.logo ? <img src={s.logo} alt="" className="size-13 rounded-lg object-contain" /> : <Mark size={46} />}<div><p className="text-[17px] font-bold">{s.clinicName}</p><p className="text-[#53667d]">{s.address}</p><p className="text-[#53667d]"><bdi dir="ltr">{s.phone}</bdi></p></div></div>
        <div className="text-end"><h1 className="text-[19px] font-bold">{title}</h1>{meta}</div>
      </header>
      {children}
      <footer className="mt-8 border-t border-[#d9e1ea] pt-2 text-[11px] text-[#67788d]">طُبع في {fmtStamp(new Date().toISOString())}. نسخة تجريبية تعمل ببيانات مؤقتة داخل المتصفح.</footer>
    </article>
  )
}
const Line = ({ k, v, strong }: { k: string; v: ReactNode; strong?: boolean }) => <div className={`flex justify-between gap-6 py-1 ${strong ? 'border-t border-[#0b2545] text-[15px] font-bold' : ''}`}><span>{k}</span><span className="tnum">{v}</span></div>
const Who = ({ p }: { p?: Patient }) => <p><b>{p?.name}</b><br />ملف رقم {p?.number}&rlm;، هاتف <bdi dir="ltr">{p?.phone}</bdi></p>

export function InvoiceDoc({ inv }: { inv: Invoice }) {
  const db = getDB(), t = invoiceTotals(db, inv), pays = indexBy(db.payments, 'invoiceId').get(inv.id) ?? []
  return (
    <Doc title="فاتورة" meta={<p className="tnum">{inv.number}<br />{fmtDate(inv.date)}</p>}>
      <div className="mb-4 flex justify-between gap-6"><Who p={byId(db.patients, inv.patientId)} /><p className="text-end">الطبيب: {byId(db.employees, inv.dentistId)?.name}<br />الاستحقاق: {fmtDate(inv.dueDate)}<br />الحالة: {INVOICE[t.status].label}</p></div>
      <table><thead><tr><th>البند</th><th>الأسنان</th><th>السعر</th><th>الكمية</th><th>الخصم</th><th>الصافي</th></tr></thead><tbody>{inv.items.map((i) => <tr key={i.id}><td>{i.name}</td><td><bdi dir="ltr">{i.teeth.join(', ') || '—'}</bdi></td><td>{num(i.price)}</td><td>{num(i.qty)}</td><td>{num(i.discount)}</td><td>{num(lineNet(i))}</td></tr>)}</tbody></table>
      <div className="ms-auto mt-4 w-64"><Line k="المجموع" v={money(t.subtotal)} />{t.discount > 0 && <Line k="الخصم" v={money(-t.discount)} />}{t.tax > 0 && <Line k={`ضريبة ${inv.taxRate}%`} v={money(t.tax)} />}<Line strong k="الإجمالي" v={money(t.total)} /><Line k="المدفوع" v={money(t.paid)} /><Line k="المتبقي" v={money(t.remaining)} /></div>
      {!!pays.length && <><h2 className="mt-4 mb-1 font-bold">المدفوعات</h2><table><tbody>{pays.map((p) => <tr key={p.id}><td>{p.number}</td><td>{fmtDate(dayOf(p.at))}</td><td>{METHOD[p.method]}</td><td>{p.kind === 'refund' ? 'استرداد' : 'دفعة'}</td><td>{money(p.kind === 'refund' ? -p.amount : p.amount)}</td></tr>)}</tbody></table></>}
      {inv.notes && <p className="mt-4">ملاحظات: {inv.notes}</p>}
    </Doc>
  )
}
export function ReceiptDoc({ pay }: { pay: Payment }) {
  const db = getDB(), inv = byId(db.invoices, pay.invoiceId), t = inv && invoiceTotals(db, inv)
  return (
    <Doc title={pay.kind === 'refund' ? 'إيصال استرداد' : 'إيصال سداد'} meta={<p className="tnum">{pay.number}<br />{fmtStamp(pay.at)}</p>}>
      <Who p={byId(db.patients, pay.patientId)} />
      <p className="my-5 rounded-lg bg-[#eef3f8] p-4 text-center text-[24px] font-bold">{money(pay.amount)}</p>
      <Line k="طريقة الدفع" v={METHOD[pay.method]} /><Line k="عن الفاتورة" v={inv?.number} /><Line k="إجمالي الفاتورة" v={money(t?.total ?? 0)} /><Line k="المتبقي حاليًا" v={money(t?.remaining ?? 0)} /><Line k="المستلم" v={byId(db.employees, pay.employeeId)?.name} />
      <p className="mt-10">التوقيع: ............................</p>
    </Doc>
  )
}
export function StatementDoc({ patient }: { patient: Patient }) {
  const db = getDB(), b = patientBalance(db, patient.id)
  const rows = [
    ...(indexBy(db.invoices, 'patientId').get(patient.id) ?? []).filter((i) => !i.cancelled).map((i) => ({ at: i.createdAt, d: i.date, t: `فاتورة ${i.number}`, debit: invoiceTotals(db, i).total, credit: 0 })),
    ...(indexBy(db.payments, 'patientId').get(patient.id) ?? []).map((p) => ({ at: p.at, d: dayOf(p.at), t: `${p.kind === 'refund' ? 'استرداد' : 'سداد'} ${p.number} (${METHOD[p.method]})`, debit: p.kind === 'refund' ? p.amount : 0, credit: p.kind === 'refund' ? 0 : p.amount })),
  ].sort((a, z) => (a.d === z.d ? a.at.localeCompare(z.at) : a.d.localeCompare(z.d)))
  let run = 0
  return (
    <Doc title="كشف حساب مريض">
      <Who p={patient} />
      <table className="mt-4"><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>{rows.map((r, i) => { run += r.debit - r.credit; return <tr key={i}><td>{fmtDate(r.d)}</td><td>{r.t}</td><td>{r.debit ? num(r.debit) : '—'}</td><td>{r.credit ? num(r.credit) : '—'}</td><td>{num(run)}</td></tr> })}</tbody></table>
      <div className="ms-auto mt-4 w-64"><Line k="إجمالي الفواتير" v={money(b.billed)} /><Line k="إجمالي المدفوع" v={money(b.paid)} /><Line strong k="المستحق" v={money(b.remaining)} /></div>
    </Doc>
  )
}
export function ShiftDoc({ shift }: { shift: Shift }) {
  const db = getDB(), s = shiftSummary(db, shift), n = (id?: string) => byId(db.employees, id)?.name ?? '—'
  return (
    <Doc title="تقرير وردية" meta={<p className="tnum">{shift.number}<br />{shift.register}</p>}>
      <div className="mb-4 grid grid-cols-2 gap-x-10"><Line k="الوردية" v={shift.name} /><Line k="الموظف" v={n(shift.employeeId)} /><Line k="الفتح" v={fmtStamp(shift.openedAt)} /><Line k="الإغلاق" v={fmtStamp(shift.closedAt)} /><Line k="مسؤول الإغلاق" v={n(shift.closedBy)} /><Line k="المراجعة" v={shift.reviewedAt ? n(shift.reviewedBy) : 'لم تُراجع'} /></div>
      <div className="grid grid-cols-2 gap-x-10">
        <div><h2 className="font-bold">درج النقدية</h2><Line k="الرصيد الافتتاحي" v={money(shift.openingCash)} /><Line k="نقدي محصّل" v={money(s.cashReceived)} /><Line k="وارد نقدي آخر" v={money(s.cashOtherIn)} /><Line k="مصروفات نقدية" v={money(-s.cashExpenses)} /><Line k="استردادات نقدية" v={money(-s.cashRefunds)} /><Line k="منصرف نقدي آخر" v={money(-s.cashOtherOut)} /><Line strong k="المتوقع" v={money(s.expected)} /><Line k="الفعلي" v={shift.countedCash === undefined ? '—' : money(shift.countedCash)} /><Line k="الفرق" v={s.difference === undefined ? '—' : money(s.difference)} /></div>
        <div><h2 className="font-bold">الإجماليات</h2><Line k="المبيعات" v={money(s.sales)} /><Line k="التحصيل" v={money(s.collections)} /><Line k="بطاقات" v={money(s.methods.card)} /><Line k="محافظ" v={money(s.methods.wallet)} /><Line k="تحويلات" v={money(s.methods.bank)} /><Line k="أخرى" v={money(s.methods.other)} /><Line k="المصروفات" v={money(s.expenses)} /><Line k="الاستردادات" v={money(s.refunds)} /></div>
      </div>
      {shift.closingNotes && <p className="mt-3">ملاحظات الإغلاق: {shift.closingNotes}</p>}
      <h2 className="mt-4 mb-1 font-bold">الحركات</h2>
      <table><thead><tr><th>الرقم</th><th>الوقت</th><th>البيان</th><th>النوع</th><th>الطريقة</th><th>المبلغ</th></tr></thead><tbody>{s.txs.map((t) => <tr key={t.id}><td>{t.number}</td><td>{fmtTime(timeOf(t.at))}</td><td>{t.description}</td><td>{TX[t.category]}</td><td>{METHOD[t.method]}</td><td>{num(t.direction === 'in' ? t.amount : -t.amount)}</td></tr>)}</tbody></table>
    </Doc>
  )
}
export function PlanDoc({ plan }: { plan: TreatmentPlan }) {
  const db = getDB(), t = planTotals(db, plan)
  return (
    <Doc title="خطة علاج" meta={<p className="tnum">{plan.number}<br />{fmtDate(plan.createdAt)}</p>}>
      <div className="mb-4 flex justify-between"><Who p={byId(db.patients, plan.patientId)} /><p className="text-end">الطبيب: {byId(db.employees, plan.dentistId)?.name}<br />الحالة: {PLAN[plan.status].label}</p></div>
      <h2 className="mb-2 text-[16px] font-bold">{plan.title}</h2>
      <table><thead><tr><th>الإجراء</th><th>الأسنان</th><th>السعر</th><th>الكمية</th><th>الخصم</th><th>الصافي</th><th>نُفّذ</th></tr></thead><tbody>{plan.items.map((i) => <tr key={i.id}><td>{i.name}{i.description && <><br /><small>{i.description}</small></>}</td><td><bdi dir="ltr">{i.teeth.join(', ') || '—'}</bdi></td><td>{num(i.price)}</td><td>{i.qty}</td><td>{num(i.discount)}</td><td>{num(lineNet(i))}</td><td>{i.done ? 'نعم' : 'لا'}</td></tr>)}</tbody></table>
      <div className="ms-auto mt-4 w-64"><Line k="التكلفة" v={money(t.total)} /><Line k="الخصم" v={money(-t.discount)} /><Line strong k="الصافي" v={money(t.net)} /><Line k="المدفوع" v={money(t.paid)} /><Line k="المتبقي" v={money(t.remaining)} /></div>
      {plan.notes && <p className="mt-4">ملاحظات: {plan.notes}</p>}
      <p className="mt-10">موافقة المريض: ............................</p>
    </Doc>
  )
}
export function RxDoc({ rx }: { rx: Prescription }) {
  const db = getDB(), p = byId(db.patients, rx.patientId), d = byId(db.employees, rx.dentistId)
  return (
    <Doc title="روشتة" meta={<p className="tnum">{rx.number}<br />{fmtDate(rx.date)}</p>}>
      <p><b>{p?.name}</b>، {p && ageOf(p.birthDate) ? fmtAge(p.birthDate) : ''}</p>{!!p?.allergies.length && <p className="font-bold text-[#a32016]">حساسية: {p.allergies.join('، ')}</p>}
      <ol className="my-5 space-y-3">{rx.items.map((i, n) => <li key={n} className="border-b border-[#d9e1ea] pb-2"><b className="text-[15px]">{i.drug}</b><br />{[i.dose, i.frequency, i.duration].filter(Boolean).join('، ')}</li>)}</ol>
      {rx.notes && <p>{rx.notes}</p>}<p className="mt-12 text-end">{d?.name}<br />{d?.specialty}<br />التوقيع: ....................</p>
    </Doc>
  )
}
export function ToothChartDoc({ patient, teeth, dentition }: { patient: Patient; teeth: Map<number, DentalToothCondition>; dentition: Dentition }) {
  const list = [...teeth.values()].filter((t) => t.conditions.some((c) => c !== 'sound')).sort((a, b) => a.tooth - b.tooth)
  return (
    <Doc title="مخطط الأسنان"><Who p={patient} /><div className="my-4 [zoom:0.86]"><ChartView teeth={teeth} dentition={dentition} /></div>
      <table><thead><tr><th>السن</th><th>الحالة</th><th>ملاحظات</th><th>التاريخ</th></tr></thead><tbody>{list.map((t) => <tr key={t.id}><td>{t.tooth}</td><td>{t.conditions.map((c) => CONDITION[c].label).join('، ')}</td><td>{t.note || '—'}</td><td>{fmtDate(dayOf(t.updatedAt))}</td></tr>)}</tbody></table>
    </Doc>
  )
}
