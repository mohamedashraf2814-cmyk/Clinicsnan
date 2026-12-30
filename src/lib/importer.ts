import type { DB } from '../types'
import { settings as defaults } from '../data/catalog'

const LISTS = ['patients', 'appointments', 'employees', 'treatments', 'plans', 'visits', 'teeth', 'prescriptions', 'attachments', 'invoices', 'payments', 'shifts', 'transactions', 'expenses', 'inventory', 'movements', 'labCases', 'activity'] as const
const REQUIRED: Partial<Record<(typeof LISTS)[number], string[]>> = {
  patients: ['name', 'phone', 'number'], appointments: ['patientId', 'dentistId', 'date', 'start', 'duration', 'status'], employees: ['name', 'role', 'schedule'], treatments: ['name', 'price'],
  plans: ['patientId', 'items', 'status'], visits: ['patientId', 'dentistId', 'date'], teeth: ['patientId', 'tooth', 'conditions'], invoices: ['patientId', 'items', 'date', 'number'], payments: ['invoiceId', 'amount', 'method', 'at'],
  shifts: ['openingCash', 'status', 'openedAt'], transactions: ['amount', 'direction', 'method', 'at'], expenses: ['amount', 'category', 'date'], inventory: ['name', 'code'], movements: ['itemId', 'delta'], labCases: ['patientId', 'status'],
}

/** يفحص بنية الملف والعلاقات بين سجلاته قبل السماح باستبدال البيانات الحالية */
export function parseBackup(text: string): { db: DB } | { errors: string[] } {
  let x: Record<string, unknown>
  try { x = JSON.parse(text) } catch { return { errors: ['الملف ليس JSON صالحًا'] } }
  if (!x || typeof x !== 'object' || Array.isArray(x)) return { errors: ['محتوى الملف ليس نسخة احتياطية من التطبيق'] }
  if (x.version !== 1) return { errors: ['إصدار النسخة غير مدعوم'] }
  const errors: string[] = []
  for (const k of LISTS) {
    const list = x[k]
    if (!Array.isArray(list)) { errors.push(`القسم «${k}» مفقود أو غير صالح`); continue }
    const ids = new Set<string>()
    list.forEach((r, i) => {
      if (!r || typeof r !== 'object' || typeof r.id !== 'string') return void errors.push(`${k}[${i}]: سجل بدون معرّف`)
      if (ids.has(r.id)) errors.push(`${k}[${i}]: معرّف مكرر`)
      ids.add(r.id)
      for (const f of REQUIRED[k] ?? []) if (r[f] === undefined || r[f] === null) errors.push(`${k}[${i}]: الحقل ${f} مفقود`)
      for (const f of ['amount', 'openingCash', 'delta']) if (r[f] !== undefined && !Number.isFinite(r[f])) errors.push(`${k}[${i}]: قيمة ${f} ليست رقمًا`)
    })
  }
  if (!x.settings || typeof x.settings !== 'object') errors.push('الإعدادات مفقودة')
  if (errors.length) return { errors: errors.slice(0, 8) }
  const db = x as unknown as DB
  const patients = new Set(db.patients.map((p) => p.id)), invoices = new Set(db.invoices.map((p) => p.id)), items = new Set(db.inventory.map((p) => p.id))
  for (const k of ['appointments', 'visits', 'plans', 'teeth', 'invoices', 'labCases'] as const) if (db[k].some((r) => !patients.has(r.patientId))) errors.push(`«${k}» تشير إلى مريض غير موجود`)
  if (db.payments.some((p) => !invoices.has(p.invoiceId))) errors.push('مدفوعات تشير إلى فاتورة غير موجودة')
  if (db.movements.some((p) => !items.has(p.itemId))) errors.push('حركات مخزون تشير إلى صنف غير موجود')
  if (!db.employees.length) errors.push('لا يوجد موظفون في النسخة')
  if (errors.length) return { errors }
  return { db: { ...db, counters: db.counters ?? {}, messages: db.messages ?? [], readNotifications: db.readNotifications ?? [], currentUserId: db.employees.some((e) => e.id === db.currentUserId) ? db.currentUserId : db.employees[0].id, settings: { ...defaults, ...db.settings, prefs: { ...defaults.prefs, ...db.settings.prefs }, hours: { ...defaults.hours, ...db.settings.hours } } } }
}
