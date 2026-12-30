import type { Appointment, ClinicalVisit, DB, Invoice, LaboratoryCase, Patient, Payment } from '../types'
import { byId, indexBy, invoiceTotals, lineNet, patientBalance } from './finance'
import { dayOf, digits, fmtDate, fmtTime, fmtWeekday, money, relDay, today } from './format'
import { METHOD } from './status'

/** يحوّل الرقم للصيغة الدولية التي يقبلها واتساب، أو null إذا لم يكن رقم موبايل صالحًا */
export function waNumber(phone: string): string | null {
  const d = digits(phone).replace(/^00/, '')
  if (/^01[0125]\d{8}$/.test(d)) return `2${d}`
  if (/^1[0125]\d{8}$/.test(d)) return `20${d}`
  if (/^201[0125]\d{8}$/.test(d)) return d
  if (/^[1-9]\d{10,14}$/.test(d) && !d.startsWith('20')) return d
  return null
}
export const patientWa = (p?: Patient) => (p ? waNumber(p.phone) ?? waNumber(p.phone2) : null)
export const waLink = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`

const wrap = (db: DB, patientId: string, lines: (string | false | undefined)[]) => {
  const s = db.settings
  return [`*${s.clinicName}*`, `أهلًا ${byId(db.patients, patientId)?.name ?? ''}،`, '', ...lines.filter((l) => l !== false && l !== undefined), '', s.address && `العنوان: ${s.address}`, s.phone && `للتواصل: ${s.phone}`].join('\n').replace(/\n{3,}/g, '\n\n').replace(/\u200E/g, '').trim()
}
const doctor = (db: DB, id: string) => byId(db.employees, id)?.name ?? ''
const when = (d: string) => (d === today() || relDay(d) === 'غدًا' ? `${relDay(d)} ${fmtWeekday(d)} ${fmtDate(d)}` : `${fmtWeekday(d)} ${fmtDate(d)}`)

export const MSG = {
  hello: (db: DB, p: Patient) => wrap(db, p.id, ['نتواصل معك من العيادة.']),
  invoice: (db: DB, i: Invoice) => {
    const t = invoiceTotals(db, i)
    return wrap(db, i.patientId, [
      `فاتورة رقم ${i.number}`, `التاريخ: ${fmtDate(i.date)}`, `الطبيب: ${doctor(db, i.dentistId)}`, '',
      ...i.items.map((l) => `• ${l.name}${l.teeth.length ? ` (سن ${l.teeth.join('، ')})` : ''}${l.qty > 1 ? ` × ${l.qty}` : ''}: ${money(lineNet(l))}`), '',
      t.discount > 0 && `الخصم: ${money(t.discount)}`, t.tax > 0 && `الضريبة: ${money(t.tax)}`, `*الإجمالي: ${money(t.total)}*`, `المدفوع: ${money(t.paid)}`,
      t.remaining > 0 ? `*المتبقي: ${money(t.remaining)}*` : 'الفاتورة مسددة بالكامل، شكرًا لك.', t.remaining > 0 && `تاريخ الاستحقاق: ${fmtDate(i.dueDate)}`,
    ])
  },
  payment: (db: DB, p: Payment) => {
    const inv = byId(db.invoices, p.invoiceId), t = inv && invoiceTotals(db, inv)
    return wrap(db, p.patientId, [`${p.kind === 'refund' ? 'إيصال استرداد' : 'إيصال سداد'} رقم ${p.number}`, `التاريخ: ${fmtDate(dayOf(p.at))}`, `*المبلغ: ${money(p.amount)}*`, `طريقة الدفع: ${METHOD[p.method]}`, inv && `عن الفاتورة: ${inv.number}`, t && `المتبقي: ${money(t.remaining)}`])
  },
  appointment: (db: DB, a: Appointment) => wrap(db, a.patientId, ['نذكّرك بموعدك في العيادة:', `*${when(a.date)}، الساعة ${fmtTime(a.start)}*`, `مع ${doctor(db, a.dentistId)}`, '', 'برجاء الرد بـ «تأكيد»، أو أخبرنا إذا أردت تغيير الموعد.']),
  // التشخيص لا يُرسل أبدًا في الرسائل
  followUp: (db: DB, v: ClinicalVisit) => wrap(db, v.patientId, [`حان موعد المتابعة مع ${doctor(db, v.dentistId)}${v.followUp >= today() ? `، والموعد المقترح *${when(v.followUp)}*` : ''}.`, 'ما الوقت المناسب لك لنحجز الموعد؟']),
  care: (db: DB, v: ClinicalVisit) => wrap(db, v.patientId, [`نتمنى لك الراحة بعد زيارتك مع ${doctor(db, v.dentistId)}.`, v.instructions.trim() !== '' && `تعليمات الطبيب:\n${v.instructions.trim()}`, v.followUp >= today() && `موعد المتابعة المقترح: ${fmtDate(v.followUp)}`, 'إذا شعرت بألم شديد أو نزيف أو تورم، اتصل بنا فورًا.']),
  due: (db: DB, patientId: string) => {
    const open = (indexBy(db.invoices, 'patientId').get(patientId) ?? []).map((i) => ({ i, r: invoiceTotals(db, i).remaining })).filter((x) => x.r > 0)
    return wrap(db, patientId, ['نذكّرك بالمبلغ المتبقي على حسابك:', ...open.map((x) => `• ${x.i.number}: ${money(x.r)}`), `*الإجمالي: ${money(patientBalance(db, patientId).remaining)}*`, 'إذا كنت قد سددته، تجاهل هذه الرسالة.'])
  },
  lab: (db: DB, c: LaboratoryCase) => wrap(db, c.patientId, [`وصلت ${c.caseType} الخاصة بك وجاهزة للتركيب مع ${doctor(db, c.dentistId)}.`, 'ما الوقت المناسب لك لنحجز الموعد؟']),
}
