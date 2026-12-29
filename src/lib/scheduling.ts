import type { Appointment, DB, Day, ID } from '../types'
import { fmtTime, fromMin, parseDay, today, toMin } from './format'
import { byId, indexBy } from './finance'
import { WEEKDAYS } from './status'

type Slot = Pick<Appointment, 'dentistId' | 'roomId' | 'patientId' | 'date' | 'start' | 'duration'> & { id?: ID }

const live = (a: Appointment) => a.status !== 'cancelled' && a.status !== 'no_show'
export const overlaps = (a: { start: string; duration: number }, b: { start: string; duration: number }) =>
  toMin(a.start) < toMin(b.start) + b.duration && toMin(b.start) < toMin(a.start) + a.duration

/** conflicts: تعارض فعلي مع حجز آخر — warnings: خارج جدول العمل */
export function checkSlot(db: DB, s: Slot) {
  const conflicts: string[] = [], warnings: string[] = []
  if (!s.date || !s.start) return { conflicts, warnings }
  const others = (indexBy(db.appointments, 'date').get(s.date) ?? []).filter((a) => a.id !== s.id && live(a) && overlaps(a, s))
  for (const o of others) {
    const who = byId(db.patients, o.patientId)?.name ?? ''
    const at = `${fmtTime(o.start)} – ${fmtTime(fromMin(toMin(o.start) + o.duration))}`
    if (s.dentistId && o.dentistId === s.dentistId) conflicts.push(`الطبيب لديه موعد مع ${who} (${at})`)
    if (s.roomId && o.roomId === s.roomId) conflicts.push(`${byId(db.settings.rooms, s.roomId)?.name} محجوزة لـ ${who} (${at})`)
    if (s.patientId && o.patientId === s.patientId) conflicts.push(`المريض لديه موعد آخر في نفس الوقت (${at})`)
  }
  const wd = parseDay(s.date).getDay()
  const { hours } = db.settings
  if (hours.closedDays.includes(wd)) warnings.push(`العيادة مغلقة يوم ${WEEKDAYS[wd]}`)
  else if (toMin(s.start) < toMin(hours.from) || toMin(s.start) + s.duration > toMin(hours.to)) warnings.push('الموعد خارج ساعات عمل العيادة')
  const d = byId(db.employees, s.dentistId)
  if (d) {
    if (!d.schedule.days.includes(wd)) warnings.push(`${d.name} لا يعمل يوم ${WEEKDAYS[wd]}`)
    else if (toMin(s.start) < toMin(d.schedule.from) || toMin(s.start) + s.duration > toMin(d.schedule.to))
      warnings.push(`خارج ساعات عمل الطبيب (${fmtTime(d.schedule.from)} – ${fmtTime(d.schedule.to)})`)
  }
  return { conflicts: [...new Set(conflicts)], warnings }
}

/** الأوقات المتاحة للطبيب والغرفة معًا في يوم محدد */
export function freeSlots(db: DB, q: { dentistId: ID; roomId: ID; date: Day; duration: number; ignore?: ID }): string[] {
  const d = byId(db.employees, q.dentistId)
  if (!d || !q.date || !d.schedule.days.includes(parseDay(q.date).getDay())) return []
  const busy = (indexBy(db.appointments, 'date').get(q.date) ?? [])
    .filter((a) => a.id !== q.ignore && live(a) && (a.dentistId === q.dentistId || a.roomId === q.roomId))
  const n = new Date(), nowMin = q.date === today() ? n.getHours() * 60 + n.getMinutes() : -1
  const out: string[] = []
  for (let m = toMin(d.schedule.from); m + q.duration <= toMin(d.schedule.to); m += 15) {
    const start = fromMin(m)
    if (m >= nowMin && !busy.some((b) => overlaps(b, { start, duration: q.duration }))) out.push(start)
  }
  return out
}
