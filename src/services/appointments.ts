import type { Appointment, AppointmentStatus, ID } from '../types'
import { checkSlot } from '../lib/scheduling'
import { byId } from '../lib/finance'
import { fmtDate, fmtTime, now, today, uid } from '../lib/format'
import { APPT } from '../lib/status'
import { commit, find, getDB, log, nextNumber } from '../store/db'
import { createVisit } from './clinical'

export type AppointmentInput = Pick<Appointment, 'patientId' | 'dentistId' | 'roomId' | 'date' | 'start' | 'duration' | 'type' | 'notes'> & Partial<Pick<Appointment, 'status' | 'walkIn' | 'receptionNotes'>>

export function saveAppointment(input: AppointmentInput, id?: ID, allowConflict = false): ID {
  const { conflicts } = checkSlot(getDB(), { ...input, id })
  if (conflicts.length && !allowConflict) throw new Error(conflicts[0])
  return commit((d) => {
    const who = find(d.patients, input.patientId).name
    if (id) {
      const a = find(d.appointments, id)
      const moved = a.date !== input.date || a.start !== input.start
      Object.assign(a, input)
      if (moved && (a.status === 'no_show' || a.status === 'cancelled')) a.status = 'confirmed'
      log(d, 'appointment', moved ? `نقل موعد ${who} إلى ${fmtDate(input.date)} ${fmtTime(input.start)}` : `تعديل موعد ${who}`, `/patients/${input.patientId}`)
      return id
    }
    const status = input.status ?? 'confirmed'
    const a: Appointment = {
      receptionNotes: '', walkIn: false, ...input, id: uid('ap'), number: nextNumber(d, 'appointment', 'A'), status,
      ...(status === 'waiting' || status === 'arrived' ? { arrivedAt: now() } : {}),
    }
    d.appointments.push(a)
    log(d, 'appointment', a.walkIn ? `حضور بدون موعد: ${who}` : `حجز موعد لـ ${who} يوم ${fmtDate(a.date)}`, `/patients/${a.patientId}`)
    return a.id
  })
}

export function setAppointmentStatus(id: ID, status: AppointmentStatus) {
  const a0 = byId(getDB().appointments, id)
  if (!a0) return
  if (status === 'in_session') {
    const clash = getDB().appointments.find((a) => a.id !== id && a.date === a0.date && a.status === 'in_session' && a.roomId === a0.roomId)
    if (clash) throw new Error(`${byId(getDB().settings.rooms, a0.roomId)?.name} مشغولة الآن. غيّر الغرفة أو أنهِ الجلسة الحالية أولًا.`)
  }
  commit((d) => {
    const a = find(d.appointments, id)
    a.status = status
    if (status === 'arrived' || status === 'waiting') a.arrivedAt ??= now()
    if (status === 'in_session') { a.arrivedAt ??= now(); a.startedAt = now() }
    if (status === 'completed') a.completedAt = now()
    if (status === 'confirmed') { delete a.arrivedAt; delete a.startedAt; delete a.completedAt }
    log(d, 'appointment', `${find(d.patients, a.patientId).name}: ${APPT[status].label}`, `/patients/${a.patientId}`)
  })
}
export const patchAppointment = (id: ID, patch: Partial<Appointment>) => commit((d) => { Object.assign(find(d.appointments, id), patch) })
export const deleteAppointment = (id: ID) => {
  if (getDB().visits.some((v) => v.appointmentId === id)) throw new Error('الموعد مرتبط بزيارة مسجلة، يمكن إلغاؤه فقط')
  commit((d) => { d.appointments = d.appointments.filter((a) => a.id !== id) })
}

/** يبدأ الجلسة ويفتح زيارة طبية واحدة مرتبطة بالموعد */
export function startSession(id: ID): ID {
  const a = byId(getDB().appointments, id)
  if (!a) throw new Error('الموعد غير موجود')
  if (a.status !== 'in_session' && a.status !== 'completed') setAppointmentStatus(id, 'in_session')
  const old = getDB().visits.find((v) => v.appointmentId === id)
  return old?.id ?? createVisit({ patientId: a.patientId, dentistId: a.dentistId, appointmentId: id, date: a.date > today() ? today() : a.date })
}
