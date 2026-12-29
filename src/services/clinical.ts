import type { ClinicalVisit, DentalToothCondition, ID, LaboratoryCase, LabStatus, PlanItem, PlanStatus, Prescription, ToothCondition, Treatment, TreatmentPlan } from '../types'
import { addDays, now, today, uid } from '../lib/format'
import { byId, isInvoiced, planDiscountShares } from '../lib/finance'
import { LAB, LAB_CATEGORY, PLAN } from '../lib/status'
import { commit, find, getDB, log, nextNumber } from '../store/db'
import { toggleCondition } from '../lib/dental'
import { createExpense, newInvoice } from './billing'

// ─── الزيارات ───
export const createVisit = (v: Pick<ClinicalVisit, 'patientId' | 'dentistId' | 'date'> & { appointmentId?: ID }) =>
  commit((d) => {
    const x: ClinicalVisit = { complaint: '', examination: '', findings: '', diagnosis: '', treatmentNotes: '', recommended: '', instructions: '', followUp: '', status: 'open', ...v, id: uid('vs'), number: nextNumber(d, 'visit', 'V') }
    d.visits.push(x)
    log(d, 'clinical', `فتح زيارة لـ ${find(d.patients, v.patientId).name}`, `/clinical/${x.id}`)
    return x.id
  })
export const patchVisit = (id: ID, patch: Partial<ClinicalVisit>) => commit((d) => { Object.assign(find(d.visits, id), patch) })
export const completeVisit = (id: ID) => commit((d) => {
  const v = find(d.visits, id)
  if (!v.diagnosis.trim()) throw new Error('اكتب تشخيص الطبيب قبل إنهاء الزيارة')
  v.status = 'completed'
  const a = d.appointments.find((x) => x.id === v.appointmentId)
  if (a && a.status !== 'completed') { a.status = 'completed'; a.completedAt = now() }
  log(d, 'clinical', `إنهاء زيارة ${find(d.patients, v.patientId).name}`, `/clinical/${id}`)
})
export const deleteVisit = (id: ID) => commit((d) => { d.visits = d.visits.filter((v) => v.id !== id) })

// ─── مخطط الأسنان ───
type ToothPatch = Pick<DentalToothCondition, 'conditions' | 'surfaces' | 'note'>
export const saveTooth = (patientId: ID, tooth: number, patch: ToothPatch) => commit((d) => {
  const at = now(), by = d.currentUserId
  const entry = { at, by, conditions: patch.conditions, note: patch.note }
  const old = d.teeth.find((t) => t.patientId === patientId && t.tooth === tooth)
  if (old) Object.assign(old, patch, { updatedAt: at, updatedBy: by, history: [...old.history, entry] })
  else d.teeth.push({ id: uid('th'), patientId, tooth, ...patch, updatedAt: at, updatedBy: by, history: [entry] })
  log(d, 'clinical', `تحديث السن ${tooth} لـ ${find(d.patients, patientId).name}`, `/odontogram?patient=${patientId}`)
})
const applyResult = (patientId: ID, tooth: number, c: ToothCondition, note: string) => {
  const old = getDB().teeth.find((t) => t.patientId === patientId && t.tooth === tooth)
  const base = (old?.conditions ?? []).filter((x) => x !== 'caries' && x !== 'follow_up')
  const surfaces = c === 'extracted' || c === 'implant' ? {} : Object.fromEntries(Object.keys(old?.surfaces ?? {}).map((k) => [k, 'filling']))
  saveTooth(patientId, tooth, { conditions: (base as ToothCondition[]).includes(c) ? base : toggleCondition(base, c), surfaces, note: old?.note || note })
}

// ─── خطط العلاج ───
export type PlanInput = Omit<TreatmentPlan, 'id' | 'number' | 'createdAt'>
export const planItem = (s: Treatment, teeth: number[] = []): PlanItem => ({ id: uid('pi'), serviceId: s.id, name: s.name, teeth, description: '', price: s.price, qty: Math.max(1, teeth.length), discount: 0, minutes: s.minutes, done: false })
export const savePlan = (p: PlanInput, id?: ID) => commit((d) => {
  if (id) { Object.assign(find(d.plans, id), p); return id }
  const x = { ...p, id: uid('pl'), number: nextNumber(d, 'plan', 'TP'), createdAt: today() }
  d.plans.push(x)
  log(d, 'plan', `خطة علاج جديدة لـ ${find(d.patients, p.patientId).name}: ${p.title}`, `/plans/${x.id}`)
  return x.id
})
export const setPlanStatus = (id: ID, status: PlanStatus) => commit((d) => {
  const p = find(d.plans, id); p.status = status
  log(d, 'plan', `${p.number}: ${PLAN[status].label}`, `/plans/${id}`)
})
export const deletePlan = (id: ID) => {
  const p = byId(getDB().plans, id)
  if (p?.items.some((i) => isInvoiced(getDB(), i))) throw new Error('الخطة عليها فواتير قائمة، يمكن إلغاؤها فقط')
  commit((d) => { d.plans = d.plans.filter((x) => x.id !== id) })
}
export function toggleItemDone(planId: ID, itemId: ID): { marked: number[] } {
  const plan = byId(getDB().plans, planId), item = plan?.items.find((i) => i.id === itemId)
  if (!plan || !item) return { marked: [] }
  const done = !item.done
  commit((d) => {
    const p = find(d.plans, planId), i = find(p.items, itemId)
    i.done = done
    if (done) i.doneAt = now(); else delete i.doneAt
    const n = p.items.filter((x) => x.done).length
    if (n === p.items.length) p.status = 'completed'
    else if (n || p.status === 'completed') p.status = 'in_progress'
    log(d, 'plan', `${done ? 'تنفيذ' : 'تراجع عن تنفيذ'} ${i.name} – ${p.number}`, `/plans/${planId}`)
  })
  const result = byId(getDB().treatments, item.serviceId)?.toothResult
  if (!done || !result) return { marked: [] }
  item.teeth.forEach((t) => applyResult(plan.patientId, t, result, item.name))
  return { marked: item.teeth }
}
/** يصدر فاتورة بالإجراءات المختارة ويمنع فوترة نفس الإجراء مرتين */
export function invoicePlanItems(planId: ID, ids: ID[]): ID {
  const db = getDB(), plan = byId(db.plans, planId)
  if (!plan) throw new Error('الخطة غير موجودة')
  const items = plan.items.filter((i) => ids.includes(i.id) && !isInvoiced(db, i))
  if (!items.length) throw new Error('اختر إجراءً واحدًا على الأقل لم تصدر له فاتورة')
  const shares = planDiscountShares(db, plan, ids)
  return commit((d) => {
    const inv = newInvoice(d, {
      patientId: plan.patientId, dentistId: plan.dentistId, planId, date: today(), dueDate: addDays(today(), 14), notes: `من خطة العلاج ${plan.number}`,
      discount: Object.values(shares).reduce((a, b) => a + b, 0),
      items: items.map((i) => ({ id: uid('li'), serviceId: i.serviceId, name: i.name, teeth: i.teeth, price: i.price, qty: i.qty, discount: i.discount, planItemId: i.id })),
    })
    const p = find(d.plans, planId)
    for (const i of p.items) if (ids.includes(i.id) && items.some((x) => x.id === i.id)) { i.invoiceId = inv; i.planDiscountShare = shares[i.id] ?? 0 }
    if (['proposed', 'awaiting'].includes(p.status)) p.status = 'approved'
    return inv
  })
}

// ─── الروشتات ───
export const savePrescription = (rx: Omit<Prescription, 'id' | 'number'>) => commit((d) => {
  const id = uid('rx'); d.prescriptions.push({ ...rx, id, number: nextNumber(d, 'rx', 'RX') })
  log(d, 'clinical', `روشتة لـ ${find(d.patients, rx.patientId).name}`, `/patients/${rx.patientId}?tab=prescriptions`)
  return id
})
export const deletePrescription = (id: ID) => commit((d) => { d.prescriptions = d.prescriptions.filter((r) => r.id !== id) })

// ─── الخدمات ───
export const saveTreatment = (t: Omit<Treatment, 'id'>, id?: ID) => commit((d) => {
  if (id) { const x = find(d.treatments, id); delete x.toothResult; Object.assign(x, t) } else d.treatments.push({ ...t, id: uid('sv') })
  log(d, 'settings', `${id ? 'تعديل' : 'إضافة'} خدمة ${t.name}`, '/services')
})
export const deleteTreatment = (id: ID) => commit((d) => { d.treatments = d.treatments.filter((t) => t.id !== id) })

// ─── المعامل ───
export type LabInput = Omit<LaboratoryCase, 'id' | 'number' | 'expenseId'>
const FLOW = Object.keys(LAB) as LabStatus[]
export const nextLabStatus = (s: LabStatus): LabStatus | undefined => FLOW[FLOW.indexOf(s) + 1]
export const saveLabCase = (c: LabInput, id?: ID) => commit((d) => {
  if (id) { Object.assign(find(d.labCases, id), c); return id }
  const x = { ...c, id: uid('lb'), number: nextNumber(d, 'lab', 'LAB') }
  d.labCases.push(x)
  log(d, 'lab', `حالة معمل جديدة لـ ${find(d.patients, c.patientId).name}`, '/lab')
  return x.id
})
export const setLabStatus = (id: ID, status: LabStatus) => commit((d) => {
  const c = find(d.labCases, id)
  c.status = status
  if (status !== 'new' && !c.sentAt) { c.sentAt = today(); c.expectedAt ||= addDays(today(), 7) }
  if ((status === 'received' || status === 'delivered') && !c.deliveredAt) c.deliveredAt = today()
  if (FLOW.indexOf(status) < FLOW.indexOf('received')) c.deliveredAt = ''
  log(d, 'lab', `${c.number}: ${LAB[status].label}`, '/lab')
})
export const payLabCase = (id: ID, method: Parameters<typeof createExpense>[0]['method'], shiftId?: ID) => {
  const c = byId(getDB().labCases, id)
  if (!c || c.expenseId) throw new Error('تكلفة الحالة مسددة بالفعل')
  const expenseId = createExpense({ category: LAB_CATEGORY, description: `${c.lab} – ${c.number}`, amount: c.cost, date: today(), method, notes: '', labCaseId: id, shiftId })
  commit((d) => { find(d.labCases, id).expenseId = expenseId })
}
export const deleteLabCase = (id: ID) => {
  if (byId(getDB().labCases, id)?.expenseId) throw new Error('الحالة لها مصروف مسجل ولا يمكن حذفها')
  commit((d) => { d.labCases = d.labCases.filter((c) => c.id !== id) })
}
