import type { DB } from '../types'

/**
 * خدمة التخزين المركزية. لا يلمس أي جزء آخر من التطبيق مساحة التخزين مباشرة.
 * لتغيير مكان التخزين لاحقًا (IndexedDB أو API) اكتب StorageDriver آخر
 * وغيّر السطر `const driver = ...` فقط.
 */
export interface StorageDriver {
  read(): string | null
  write(value: string): void
  clear(): void
}

export const STORAGE_KEY = 'nawajez.db'

const webStorage = (get: () => Storage): StorageDriver => ({
  read: () => { try { return get().getItem(STORAGE_KEY) } catch { return null } },
  write: (v) => get().setItem(STORAGE_KEY, v),
  clear: () => { try { get().removeItem(STORAGE_KEY) } catch { /* التخزين محجوب */ } },
})

export const sessionDriver = webStorage(() => window.sessionStorage)
export const localDriver = webStorage(() => window.localStorage)

/** البيانات تبقى على هذا الجهاز بعد إغلاق التطبيق. للحفظ المؤقت فقط استخدم sessionDriver */
const driver: StorageDriver = localDriver

export const storage = {
  load(): DB | null {
    const raw = driver.read()
    if (!raw) return null
    try { const db = JSON.parse(raw) as DB; db.messages ??= []; return db } catch { return null }
  },
  save(db: DB): { ok: boolean } {
    try { driver.write(JSON.stringify(db)); return { ok: true } } catch { return { ok: false } }
  },
  clear: () => driver.clear(),
  /** الحجم التقريبي بالبايت (المتصفح يخزن كل حرف في بايتين) */
  size: () => (driver.read()?.length ?? 0) * 2,
}
