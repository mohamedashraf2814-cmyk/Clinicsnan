import type { Attachment, DB, ID, Patient, PatientStatus } from '../types'
import { byId, indexBy } from '../lib/finance'
import { digits, now, today, uid } from '../lib/format'
import { commit, find, getDB, log, nextNumber } from '../store/db'

export type PatientInput = Omit<Patient, 'id' | 'number' | 'registeredAt'>
export const emptyPatient = (): PatientInput => ({
  name: '', phone: '', phone2: '', gender: 'male', birthDate: '', address: '', medicalHistory: '', allergies: [], chronic: [], medications: '',
  previousDental: '', clinicalNotes: '', emergencyName: '', emergencyPhone: '',
})

export const samePhone = (db: DB, phone: string, except?: ID) => {
  const d = digits(phone)
  return d.length < 7 ? [] : db.patients.filter((p) => p.id !== except && (digits(p.phone) === d || digits(p.phone2) === d))
}

export function patientStatus(db: DB, id: ID): PatientStatus {
  const appts = indexBy(db.appointments, 'patientId').get(id) ?? []
  const T = today()
  const live = appts.filter((a) => a.date === T)
  if (live.some((a) => a.status === 'in_session')) return 'in_clinic'
  if (live.some((a) => a.status === 'waiting' || a.status === 'arrived')) return 'waiting'
  if ((indexBy(db.plans, 'patientId').get(id) ?? []).some((p) => p.status === 'approved' || p.status === 'in_progress')) return 'in_treatment'
  const past = appts.filter((a) => a.date <= T && a.status !== 'confirmed')
  const last = past.reduce<(typeof past)[number] | undefined>((m, a) => (!m || a.date + a.start > m.date + m.start ? a : m), undefined)
  if (!last) return 'new'
  return last.status === 'completed' ? 'done' : last.status === 'cancelled' ? 'cancelled' : 'no_show'
}

export const createPatient = (input: PatientInput) =>
  commit((d) => {
    const p: Patient = { ...input, id: uid('pt'), number: nextNumber(d, 'patient', 'P'), registeredAt: today() }
    d.patients.push(p)
    log(d, 'patient', `تسجيل مريض جديد: ${p.name}`, `/patients/${p.id}`)
    return p.id
  })
export const updatePatient = (id: ID, input: Partial<PatientInput>) =>
  commit((d) => { const p = find(d.patients, id); Object.assign(p, input); log(d, 'patient', `تعديل بيانات ${p.name}`, `/patients/${id}`) })

export const deletePatient = (id: ID) => {
  const db = getDB()
  if (db.invoices.some((i) => i.patientId === id)) throw new Error('لا يمكن حذف مريض له فواتير حتى لا تختل السجلات المالية')
  if (db.labCases.some((i) => i.patientId === id)) throw new Error('لا يمكن حذف مريض له حالات معمل')
  commit((d) => {
    log(d, 'patient', `حذف ملف ${byId(db.patients, id)?.name}`)
    d.patients = d.patients.filter((p) => p.id !== id)
    d.appointments = d.appointments.filter((p) => p.patientId !== id)
    d.visits = d.visits.filter((p) => p.patientId !== id)
    d.teeth = d.teeth.filter((p) => p.patientId !== id)
    d.plans = d.plans.filter((p) => p.patientId !== id)
    d.prescriptions = d.prescriptions.filter((p) => p.patientId !== id)
    d.attachments = d.attachments.filter((p) => p.patientId !== id)
  })
}
export const addAttachment = (a: Omit<Attachment, 'id' | 'at'>) => commit((d) => { d.attachments.push({ ...a, id: uid('at'), at: now() }) })
export const removeAttachment = (id: ID) => commit((d) => { d.attachments = d.attachments.filter((a) => a.id !== id) })
