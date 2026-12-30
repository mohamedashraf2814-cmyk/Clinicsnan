import type { ClinicSettings, DB, Employee, ID, MessageLog } from '../types'
import { byId, itemQty, outstandingInvoices, shiftSummary } from '../lib/finance'
import { addDays, daysBetween, fmtDate, money, now, num, plural, today, uid } from '../lib/format'
import { commit, find, getDB, log } from '../store/db'

export const saveSettings = (p: Partial<ClinicSettings>) => commit((d) => { Object.assign(d.settings, p); log(d, 'settings', 'تحديث إعدادات العيادة', '/settings') })
export interface SetupInput { clinicName: string; phone: string; owner: string; rooms: number; dentists: { name: string; specialty: string; fee: number; rate: number }[] }
/** أول تشغيل: بيانات العيادة وفريق الأطباء */
export const completeSetup = (x: SetupInput) => commit((d) => {
  d.settings.clinicName = x.clinicName.trim()
  d.settings.phone = x.phone.trim()
  d.settings.rooms = Array.from({ length: x.rooms }, (_, i) => ({ id: `rm_${i + 1}`, name: `عيادة ${i + 1}` }))
  find(d.employees, d.currentUserId).name = x.owner.trim()
  const { from, to } = d.settings.hours
  x.dentists.forEach((t, i) => d.employees.push({
    id: uid('em'), name: /^د[./]/.test(t.name.trim()) ? t.name.trim() : `د. ${t.name.trim()}`, role: 'dentist', phone: '', email: '', active: true, schedule: { days: [6, 0, 1, 2, 3, 4], from, to },
    specialty: t.specialty.trim(), roomIds: [`rm_${(i % x.rooms) + 1}`], consultationFee: t.fee, commissionRate: t.rate,
  }))
  log(d, 'settings', `بدء تشغيل ${d.settings.clinicName}`, '/settings')
})
export const switchUser = (id: ID) => commit((d) => { d.currentUserId = id })

export const saveEmployee = (e: Omit<Employee, 'id'>, id?: ID) => commit((d) => {
  if (id) { Object.assign(find(d.employees, id), e); return id }
  const nid = uid('em')
  d.employees.push({ ...e, id: nid })
  log(d, 'settings', `إضافة موظف: ${e.name}`, `/staff/${nid}`)
  return nid
})
export const deleteEmployee = (id: ID) => {
  const db = getDB()
  if (db.currentUserId === id) throw new Error('لا يمكن حذف المستخدم الحالي')
  const linked = db.appointments.some((x) => x.dentistId === id) || db.invoices.some((x) => x.dentistId === id) || db.shifts.some((x) => x.employeeId === id) || db.transactions.some((x) => x.employeeId === id)
  if (linked) throw new Error('الموظف مرتبط بسجلات سابقة. يمكنك إيقافه بدل حذفه.')
  commit((d) => { d.employees = d.employees.filter((x) => x.id !== id) })
}
const MESSAGE: Record<MessageLog['kind'], string> = { hello: 'محادثة', invoice: 'فاتورة', payment: 'إيصال', appointment: 'تذكير موعد', followUp: 'متابعة', care: 'اطمئنان', due: 'تذكير بمستحقات', lab: 'تركيبة جاهزة' }
export const recordMessage = (patientId: ID, kind: MessageLog['kind'], refId: ID) => commit((d) => {
  d.messages.push({ id: uid('ms'), patientId, kind, refId, at: now(), employeeId: d.currentUserId })
  if (d.messages.length > 1500) d.messages.splice(0, d.messages.length - 1500)
  log(d, 'appointment', `واتساب (${MESSAGE[kind]}) إلى ${find(d.patients, patientId).name}`, `/patients/${patientId}`)
})
export const markRead = (ids: string[]) => commit((d) => { d.readNotifications = [...new Set([...d.readNotifications, ...ids])].slice(-300) })

export interface Notice { id: string; tone: 'red' | 'amber' | 'blue'; title: string; body: string; link: string }
/** التنبيهات تُشتق من البيانات الحالية وتختفي وحدها بزوال سببها */
export function notices(db: DB): Notice[] {
  const T = today(), out: Notice[] = []
  for (const s of db.shifts.filter((x) => x.status === 'closed' && !x.reviewedAt)) {
    const diff = shiftSummary(db, s).difference
    if (diff) out.push({ id: `shift-${s.id}`, tone: 'red', title: `فرق نقدية في ${s.number}`, body: `${money(diff)} بانتظار مراجعة المدير`, link: `/shifts/${s.id}` })
  }
  for (const i of db.inventory) {
    const q = itemQty(db, i.id)
    if (q <= i.minQty) out.push({ id: `low-${i.id}-${q}`, tone: 'amber', title: `مخزون منخفض: ${i.name}`, body: `المتبقي ${num(q)} ${i.unit}، والحد الأدنى ${num(i.minQty)}`, link: '/inventory?stock=low' })
    if (i.expiry && q > 0 && i.expiry <= addDays(T, 45)) out.push({ id: `exp-${i.id}`, tone: i.expiry < T ? 'red' : 'amber', title: `${i.expiry < T ? 'انتهت صلاحية' : 'صلاحية قريبة'}: ${i.name}`, body: fmtDate(i.expiry), link: '/inventory?stock=expiring' })
  }
  for (const c of db.labCases) if (c.expectedAt && c.expectedAt < T && ['sent', 'in_progress'].includes(c.status)) out.push({ id: `lab-${c.id}`, tone: 'amber', title: `تأخر المعمل: ${c.number}`, body: `${byId(db.patients, c.patientId)?.name}، متأخرة ${daysBetween(c.expectedAt, T)} يوم`, link: '/lab' })
  const remind = db.appointments.filter((a) => a.date === addDays(T, 1) && a.status === 'confirmed' && !db.messages.some((m) => m.kind === 'appointment' && m.refId === a.id)).length
  if (remind) out.push({ id: `remind-${T}`, tone: 'blue', title: 'تذكير مواعيد الغد', body: `${plural(remind, ['موعد واحد لم يُذكَّر صاحبه', 'موعدان لم يُذكَّر أصحابهما', 'مواعيد لم يُذكَّر أصحابها', 'موعدًا لم يُذكَّر أصحابها'])} على واتساب`, link: '/followups' })
  const late = outstandingInvoices(db).filter((x) => x.inv.dueDate < T)
  if (late.length) out.push({ id: `late-${late.length}`, tone: 'blue', title: 'فواتير تجاوزت موعد الاستحقاق', body: `${late.length} فاتورة بإجمالي ${money(late.reduce((a, x) => a + x.t.remaining, 0))}`, link: '/billing?status=overdue' })
  return out
}
