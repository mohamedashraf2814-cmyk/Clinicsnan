import type { Surface, ToothCondition } from '../types'

/** ترقيم FDI — من يسار الشاشة ليمينها كما يرى الطبيب المريض: يمين المريض على يسار الشاشة */
export const PERMANENT = {
  upper: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28],
  lower: [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38],
}
export const PRIMARY = {
  upper: [55, 54, 53, 52, 51, 61, 62, 63, 64, 65],
  lower: [85, 84, 83, 82, 81, 71, 72, 73, 74, 75],
}
export type Dentition = 'permanent' | 'primary'
export const ALL_TEETH = [...PERMANENT.upper, ...PERMANENT.lower, ...PRIMARY.upper, ...PRIMARY.lower]

export type ToothKind = 'incisor' | 'canine' | 'premolar' | 'molar'
export const quadrant = (t: number) => Math.floor(t / 10)
export const isPrimary = (t: number) => t >= 50
export const isUpper = (t: number) => [1, 2, 5, 6].includes(quadrant(t))
/** هل السن على يسار الشاشة (يمين المريض)؟ */
export const isScreenLeft = (t: number) => [1, 4, 5, 8].includes(quadrant(t))
export const toothKind = (t: number): ToothKind => {
  const p = t % 10
  if (p <= 2) return 'incisor'
  if (p === 3) return 'canine'
  if (isPrimary(t)) return 'molar'
  return p <= 5 ? 'premolar' : 'molar'
}
const PERM = ['', 'القاطع الأوسط', 'القاطع الجانبي', 'الناب', 'الضاحك الأول', 'الضاحك الثاني', 'الضرس الأول', 'الضرس الثاني', 'ضرس العقل']
const PRIM = ['', 'القاطع اللبني الأوسط', 'القاطع اللبني الجانبي', 'الناب اللبني', 'الضرس اللبني الأول', 'الضرس اللبني الثاني']
export const toothName = (t: number) =>
  `${(isPrimary(t) ? PRIM : PERM)[t % 10]} ${isUpper(t) ? 'العلوي' : 'السفلي'} ${isScreenLeft(t) ? 'الأيمن' : 'الأيسر'}`

export const CONDITION: Record<ToothCondition, { label: string; color: string; hint: string }> = {
  sound: { label: 'سليم', color: '#9FB2C6', hint: 'بدون علامات' },
  caries: { label: 'تسوس', color: '#D0342C', hint: 'بقعة حمراء' },
  filling: { label: 'حشو', color: '#1D6FB8', hint: 'سطح أزرق' },
  root_canal: { label: 'علاج عصب', color: '#7A45B8', hint: 'خط داخل الجذر' },
  crown: { label: 'تاج / تلبيسة', color: '#C08A1E', hint: 'تاج ذهبي' },
  extracted: { label: 'خلع', color: '#8E1B1B', hint: 'علامة ×' },
  missing: { label: 'مفقود', color: '#6B7C90', hint: 'إطار متقطع' },
  follow_up: { label: 'يحتاج متابعة', color: '#D97706', hint: 'نقطة برتقالية' },
  perio: { label: 'علاج لثة', color: '#C2407E', hint: 'خط اللثة' },
  implant: { label: 'زرعة', color: '#0E8C86', hint: 'مسمار مكان الجذر' },
}
export const CONDITIONS = Object.keys(CONDITION) as ToothCondition[]

/** حالات تلغي وجود السن الطبيعي ولا تجتمع مع غيرها */
const EXCLUSIVE: ToothCondition[] = ['extracted', 'missing']
export function toggleCondition(list: ToothCondition[], c: ToothCondition): ToothCondition[] {
  if (c === 'sound') return []
  if (list.includes(c)) return list.filter((x) => x !== c)
  if (EXCLUSIVE.includes(c)) return [c]
  let next = [...list.filter((x) => x !== 'sound' && !EXCLUSIVE.includes(x)), c]
  if (c === 'implant') next = next.filter((x) => ['implant', 'crown', 'perio', 'follow_up'].includes(x))
  else if (['caries', 'filling', 'root_canal'].includes(c)) next = next.filter((x) => x !== 'implant')
  return next
}

export const surfaceName = (t: number, s: Surface) =>
  s === 'M' ? 'الأنسي (Mesial)' : s === 'D' ? 'الوحشي (Distal)'
    : s === 'B' ? (t % 10 <= 3 ? 'الشفوي (Labial)' : 'الخدي (Buccal)')
      : s === 'L' ? (isUpper(t) ? 'الحنكي (Palatal)' : 'اللساني (Lingual)')
        : t % 10 <= 3 ? 'الحد القاطع (Incisal)' : 'الإطباقي (Occlusal)'

/** موضع كل سطح داخل الرسم حسب الفك وجهة السن */
export const surfaceAt = (t: number): Record<'top' | 'bottom' | 'left' | 'right' | 'center', Surface> => ({
  top: isUpper(t) ? 'B' : 'L',
  bottom: isUpper(t) ? 'L' : 'B',
  left: isScreenLeft(t) ? 'D' : 'M',
  right: isScreenLeft(t) ? 'M' : 'D',
  center: 'O',
})
