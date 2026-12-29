import type { ClinicSettings, Day, Stamp } from '../types'

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const longDate = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' })
const weekday = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long' })
const monthYear = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' })

let dateFormat: ClinicSettings['dateFormat'] = 'long'
export const setDateFormat = (f: ClinicSettings['dateFormat']) => { dateFormat = f }

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
/** علامة LRM تمنع انقلاب إشارة السالب داخل النص العربي */
export const num = (n: number) => (n < 0 ? '\u200E' : '') + nf.format(round2(n))
export const money = (n: number) => `${num(n)} ج.م`
export const compact = (n: number) => (Math.abs(n) >= 1000 ? `${nf.format(Math.round(n / 100) / 10)} ألف` : nf.format(n))
export const pct = (n: number) => `${nf.format(Math.round(n * 10) / 10)}%`

const pad = (n: number) => String(n).padStart(2, '0')
export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = (): Day => toDay(new Date())
export const parseDay = (d: Day) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd) }
export const addDays = (d: Day, n: number): Day => { const x = parseDay(d); x.setDate(x.getDate() + n); return toDay(x) }
export const addMonths = (d: Day, n: number): Day => { const x = parseDay(d); return toDay(new Date(x.getFullYear(), x.getMonth() + n, 1)) }
export const daysBetween = (a: Day, b: Day) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 864e5)
export const startOfWeek = (d: Day): Day => addDays(d, -((parseDay(d).getDay() + 1) % 7)) // الأسبوع يبدأ السبت

const dayCache = new Map<Stamp, Day>()
export const dayOf = (s: Stamp): Day => {
  let v = dayCache.get(s)
  if (!v) { v = toDay(new Date(s)); dayCache.set(s, v) }
  return v
}
export const now = (): Stamp => new Date().toISOString()

export const fmtDate = (d?: Day | '') => {
  if (!d) return '—'
  if (dateFormat === 'numeric') { const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y}` }
  return longDate.format(parseDay(d))
}
export const fmtShort = (d: Day) => shortDate.format(parseDay(d))
export const fmtWeekday = (d: Day) => weekday.format(parseDay(d))
export const fmtMonth = (d: Day) => monthYear.format(parseDay(d))
export const fmtTime = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'ص' : 'م'}`
}
export const timeOf = (s: Stamp) => { const d = new Date(s); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
export const fmtStamp = (s?: Stamp) => (s ? `${fmtDate(dayOf(s))}، ${fmtTime(timeOf(s))}` : '—')
export const relDay = (d: Day) => {
  const n = daysBetween(today(), d)
  return n === 0 ? 'اليوم' : n === 1 ? 'غدًا' : n === -1 ? 'أمس' : fmtDate(d)
}
export const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
export const fromMin = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`

/** صيغة العدد العربية: plural(3, ['موعد','موعدان','مواعيد','موعدًا']) */
export const plural = (n: number, [one, two, few, many]: [string, string, string, string]) => {
  if (n === 0) return `0 ${few}`
  if (n === 1) return one
  if (n === 2) return two
  const r = n % 100
  return `${nf.format(n)} ${r >= 3 && r <= 10 ? few : many}`
}

export const ageOf = (birth: Day): number => {
  if (!birth) return 0
  const b = parseDay(birth), t = new Date()
  let a = t.getFullYear() - b.getFullYear()
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--
  return a
}
export const fmtAge = (birth: Day) => (birth ? plural(ageOf(birth), ['سنة', 'سنتان', 'سنوات', 'سنة']) : '—')

/** توحيد الحروف العربية ليعمل البحث مهما اختلف الإملاء */
export const norm = (s: string) =>
  s.toLowerCase().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652ـ]/g, '')
    .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).trim()
export const matches = (q: string, ...fields: (string | undefined)[]) => {
  const terms = norm(q).split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  const hay = norm(fields.filter(Boolean).join(' '))
  return terms.every((t) => hay.includes(t))
}
export const digits = (s: string) => norm(s).replace(/\D/g, '')
export const uid = (p: string): string => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
