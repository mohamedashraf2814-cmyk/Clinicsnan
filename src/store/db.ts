import { produce } from 'immer'
import { create } from 'zustand'
import type { ActivityLog, DB, Employee, ID } from '../types'
import { createEmpty } from '../data/empty'
import { byId } from '../lib/finance'
import { now, setDateFormat, uid } from '../lib/format'
import { storage, STORAGE_KEY } from '../lib/storage'
import { toast } from './ui'

const initial = storage.load() ?? createEmpty()
setDateFormat(initial.settings.dateFormat)

interface State { db: DB; savedAt: number | null }
export const useStore = create<State>(() => ({ db: initial, savedAt: null }))

export const getDB = () => useStore.getState().db
export const useDB = () => useStore((s) => s.db)
export const useCurrentUser = () => useStore((s) => currentUser(s.db))
export const currentUser = (db: DB = getDB()): Employee => byId(db.employees, db.currentUserId) ?? db.employees[0]

/** كل تعديل على البيانات يمر من هنا، وبعده يُحفظ تلقائيًا */
export function commit<T>(fn: (d: DB) => T): T {
  let out!: T
  const db = produce(getDB(), (d: DB) => { out = fn(d) })
  setDateFormat(db.settings.dateFormat)
  useStore.setState({ db })
  return out
}
export const replaceDB = (db: DB) => { setDateFormat(db.settings.dateFormat); useStore.setState({ db }) }

export const nextNumber = (d: DB, key: string, prefix: string, width = 4) => {
  d.counters[key] = (d.counters[key] ?? 0) + 1
  return `${prefix}-${String(d.counters[key]).padStart(width, '0')}`
}
export const log = (d: DB, type: ActivityLog['type'], text: string, link?: string) => {
  d.activity.push({ id: uid('lg'), at: now(), type, text, employeeId: d.currentUserId, ...(link ? { link } : {}) })
  if (d.activity.length > 400) d.activity.splice(0, d.activity.length - 400)
}
export const find = <T extends { id: ID }>(xs: T[], id: ID): T => {
  const x = xs.find((i) => i.id === id)
  if (!x) throw new Error('السجل غير موجود')
  return x
}

// ─── الحفظ التلقائي ───
let timer: ReturnType<typeof setTimeout> | undefined
let dirty = false, warned = false
const flush = () => {
  clearTimeout(timer)
  if (!dirty) return
  dirty = false
  if (storage.save(getDB()).ok) { warned = false; useStore.setState({ savedAt: Date.now() }) }
  else if (!warned) { warned = true; toast('تعذّر الحفظ: مساحة التخزين المؤقت ممتلئة. احذف مرفقات أو صدّر نسخة احتياطية.', 'error') }
}
useStore.subscribe((s, p) => {
  if (s.db === p.db) return
  dirty = true
  clearTimeout(timer)
  timer = setTimeout(flush, 250)
})
if (!storage.size()) { dirty = true; timer = setTimeout(flush, 50) }
addEventListener('pagehide', flush)
addEventListener('visibilitychange', () => document.hidden && flush())

// تبويب آخر عدّل البيانات: خذ نسخته بدل أن تكتب فوقها
addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || !e.newValue) return
  const db = storage.load()
  if (!db) return
  replaceDB(db)
  clearTimeout(timer)
  dirty = false
})

/** تصفير كامل: يعود النظام لأول شاشة إعداد */
export const resetAll = () => { storage.clear(); replaceDB(createEmpty()) }
/** بيانات وهمية للعرض على العملاء، تُحمَّل عند الطلب فقط */
export const loadDemo = async () => { const { createSeed } = await import('../data/seed'); replaceDB(createSeed()) }
