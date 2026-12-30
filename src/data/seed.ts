import type {
  Appointment, ClinicalVisit, DB, Day, DentalToothCondition, Expense, Invoice, InvoiceItem, LaboratoryCase, LabStatus, Patient, Payment,
  PaymentMethod, PlanStatus, Shift, ShiftTransaction, Surface, ToothCondition, Treatment, TreatmentPlan,
} from '../types'
import { addDays, addMonths, dayOf, fromMin, parseDay, round2, today, toMin } from '../lib/format'
import { dentistFinance, invoiceAmounts } from '../lib/finance'
import { COMMISSION_CATEGORY, LAB_CATEGORY, SUPPLIES_CATEGORY } from '../lib/status'
import { employees, inventorySeed, settings, treatments } from './catalog'

/**
 * بيانات تجريبية مولَّدة بالكامل. الأسماء تركيبات عشوائية وأرقام الهواتف وهمية.
 * الهواتف تبدأ بـ 019 (غير مخصصة للموبايل) حتى لا تصل رسالة تجريبية لشخص حقيقي.
 * كل رقم في لوحة المتابعة والتقارير يُحسب من هذه السجلات.
 */
const HISTORY_DAYS = 62
const FUTURE_DAYS = 14

const MALE = ['أحمد', 'محمد', 'يوسف', 'خالد', 'مصطفى', 'إبراهيم', 'عمرو', 'هشام', 'وليد', 'سامح', 'ماجد', 'رامي', 'زياد', 'عادل', 'حسام', 'جورج', 'فادي', 'أيمن', 'باسم', 'نبيل']
const FEMALE = ['منى', 'سارة', 'هبة', 'دينا', 'نهى', 'مريم', 'رانيا', 'إيمان', 'شيماء', 'آية', 'ليلى', 'نادية', 'ميرنا', 'غادة', 'سمر', 'حنان', 'أميرة', 'بسنت', 'وفاء', 'جنى']
const MIDDLE = ['محمود', 'حسن', 'سعيد', 'فتحي', 'رمضان', 'جمال', 'عبد الله', 'صلاح', 'منير', 'كمال', 'رفعت', 'أنور', 'سمير', 'لطفي']
const LAST = ['الشناوي', 'عبد الرحمن', 'السيد', 'البحيري', 'القاضي', 'حجازي', 'النمر', 'زهران', 'مرسي', 'الفقي', 'غانم', 'الطوخي', 'بدوي', 'رزق', 'سلامة', 'الجمال', 'نصار', 'عوض', 'الكيلاني', 'فهمي']
const AREAS = ['المعادي', 'مدينة نصر', 'الدقي', 'مصر الجديدة', 'شبرا', 'المهندسين', 'حلوان', 'التجمع الخامس', 'الهرم', 'الزمالك']

function rng(seed: number) {
  let a = seed
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1))
  const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)]
  const weighted = <T,>(xs: readonly (readonly [T, number])[]) => {
    let r = next() * xs.reduce((s, x) => s + x[1], 0)
    for (const [v, w] of xs) if ((r -= w) < 0) return v
    return xs[0][0]
  }
  return { next, int, pick, weighted, chance: (p: number) => next() < p }
}

const MIX: Record<string, [string, number][]> = {
  em_salma: [['sv_rct', 6], ['sv_exam', 3], ['sv_xray', 1]],
  em_karim: [['sv_comp', 6], ['sv_fill', 3], ['sv_exam', 3], ['sv_clean', 1]],
  em_nour: [['sv_fill', 4], ['sv_exam', 4], ['sv_ext', 2], ['sv_clean', 2]],
  em_hazem: [['sv_crown', 4], ['sv_fixed', 2], ['sv_exam', 3], ['sv_rem', 1]],
  em_tarek: [['sv_sext', 3], ['sv_ext', 4], ['sv_exam', 4], ['sv_impl', 1]],
  em_yasmin: [['sv_perio', 4], ['sv_scale', 5], ['sv_exam', 3]],
  em_omar: [['sv_exam', 5], ['sv_fill', 4], ['sv_scale', 3], ['sv_ext', 2]],
  em_farida: [['sv_white', 2], ['sv_comp', 5], ['sv_clean', 3], ['sv_exam', 3]],
}
const TYPE: Record<string, string> = { تشخيص: 'كشف', وقاية: 'تنظيف وتجميل', تجميل: 'تنظيف وتجميل', 'جراحة وزراعة': 'جراحة' }
const NOTES: Record<string, { complaint: string; exam: string; dx: string; tx: string; care: string }> = {
  sv_exam: { complaint: 'حضر للكشف الدوري', exam: 'فحص عام للأسنان واللثة', dx: 'سُجّل بواسطة الطبيب بعد الفحص', tx: 'كشف ومناقشة خطة العلاج', care: 'الالتزام بموعد المتابعة' },
  sv_rct: { complaint: 'ألم مستمر يزيد ليلًا', exam: 'ألم عند الطرق وحساسية للساخن', dx: 'التهاب لب غير ردود', tx: 'فتح السن وتنظيف القنوات وحشوها', care: 'تجنب المضغ على السن المعالج حتى التركيبة' },
  sv_comp: { complaint: 'حساسية مع البارد', exam: 'تسوس واضح بالسطح الإطباقي', dx: 'تسوس متوسط', tx: 'إزالة التسوس وحشو كومبوزيت', care: 'تجنب المشروبات الملونة أول 24 ساعة' },
  sv_fill: { complaint: 'تجمّع طعام بين الأسنان', exam: 'تجويف بالسطح الإطباقي', dx: 'تسوس سطحي', tx: 'تنظيف التجويف ووضع الحشو', care: 'المضغ على الجهة الأخرى اليوم' },
  sv_ext: { complaint: 'ألم وحركة بالسن', exam: 'سن متهدم وغير قابل للترميم', dx: 'سن متهدم', tx: 'خلع بسيط تحت مخدر موضعي', care: 'الضغط على الشاش 30 دقيقة وعدم المضمضة اليوم' },
  sv_sext: { complaint: 'ألم خلف آخر ضرس', exam: 'ضرس عقل مدفون جزئيًا', dx: 'ضرس عقل منطمر', tx: 'خلع جراحي وخياطة', care: 'كمادات باردة ومراجعة لفك الخياطة' },
}
const GENERIC = { complaint: 'متابعة الخطة العلاجية', exam: 'الحالة مستقرة', dx: 'حسب تقييم الطبيب المعالج', tx: 'تنفيذ الإجراء المخطط', care: 'العناية اليومية بالأسنان وتنظيفها مرتين' }

export function createSeed(reference = new Date()): DB {
  const R = rng(20261230)
  const T = today()
  const nowMs = reference.getTime()
  const counters: Record<string, number> = {}
  const seq = (k: string, prefix: string, width = 4) => { counters[k] = (counters[k] ?? 0) + 1; return `${prefix}-${String(counters[k]).padStart(width, '0')}` }
  const id = (p: string) => { counters[`_${p}`] = (counters[`_${p}`] ?? 0) + 1; return `${p}_${counters[`_${p}`]}` }

  const dentists = employees.filter((e) => e.role === 'dentist')
  const svc = (i: string) => treatments.find((t) => t.id === i) as Treatment
  const isFriday = (d: Day) => parseDay(d).getDay() === 5

  // «ساعة العرض»: يوم العمل التجريبي يبدو في منتصفه مهما كان وقت فتح التطبيق
  const openMin = isFriday(T) ? 14 * 60 : 10 * 60
  const realMin = reference.getHours() * 60 + reference.getMinutes()
  const demoMin = Math.min(Math.max(realMin, 17 * 60 + 10), 20 * 60)
  const midnight = parseDay(T).getTime()
  /** يحوّل وقت الجدول إلى طابع زمني لا يقع أبدًا في المستقبل */
  const stamp = (d: Day, min: number) => {
    if (d !== T || demoMin <= realMin) return new Date(parseDay(d).getTime() + min * 6e4).toISOString()
    const f = Math.min(1, Math.max(0, (min - openMin) / (demoMin - openMin)))
    return new Date(midnight + f * (nowMs - midnight)).toISOString()
  }

  // ─── المرضى ───
  const patients: Patient[] = []
  const used = new Set<string>()
  const newPatient = (d: Day, child: boolean): Patient => {
    const female = R.chance(0.52)
    let name = ''
    do name = `${R.pick(female ? FEMALE : MALE)} ${R.pick(MIDDLE)} ${R.pick(LAST)}`
    while (used.has(name))
    used.add(name)
    const n = patients.length + 1
    const age = child ? R.int(5, 11) : R.int(18, 68)
    const chronic = !child && age > 42 && R.chance(0.4) ? [R.pick(['السكري', 'ضغط الدم المرتفع', 'أمراض القلب'])] : []
    const allergies = R.chance(0.12) ? [R.pick(['البنسلين', 'اللاتكس', 'الأسبرين'])] : []
    const p: Patient = {
      id: id('pt'), number: seq('patient', 'P'), name, phone: `0190000${String(1000 + n)}`, phone2: R.chance(0.2) ? `0190000${String(3000 + n)}` : '',
      gender: female ? 'female' : 'male', birthDate: addDays(`${Number(T.slice(0, 4)) - age}-01-01`, R.int(0, 360) - 365), address: R.pick(AREAS), registeredAt: d > T ? T : d,
      medicalHistory: chronic.length ? 'متابع مع طبيب باطنة' : '', allergies, chronic,
      medications: chronic.includes('السكري') ? 'علاج منتظم للسكري' : chronic.length ? 'علاج منتظم للضغط' : '',
      previousDental: R.chance(0.35) ? R.pick(['حشوات سابقة', 'خلع ضرس العقل', 'تقويم سابق', 'تركيبات قديمة']) : '',
      clinicalNotes: chronic.length ? 'يُراجع قياس اليوم قبل أي إجراء جراحي' : '',
      emergencyName: child ? 'ولي الأمر' : R.chance(0.5) ? `${R.pick(MALE)} ${name.split(' ').at(-1)}` : '',
      emergencyPhone: child || R.chance(0.5) ? `0190000${String(4000 + n)}` : '',
    }
    patients.push(p)
    return p
  }
  const isChild = (p: Patient) => Number(T.slice(0, 4)) - Number(p.birthDate.slice(0, 4)) < 13
  const start = addDays(T, -HISTORY_DAYS)
  for (let i = 0; i < 55; i++) newPatient(addDays(start, -R.int(1, 240)), i % 7 === 0)

  // ─── دفاتر العمل ───
  const appointments: Appointment[] = [], visits: ClinicalVisit[] = [], invoices: Invoice[] = [], payments: Payment[] = []
  const expenses: Expense[] = [], transactions: ShiftTransaction[] = [], teeth: DentalToothCondition[] = []
  type Money = { at: string; day: Day; min: number; run: (shiftId?: string, by?: string) => void }
  const queue: Money[] = [] // كل حركة مالية تُسجَّل لاحقًا داخل ورديتها
  const desk = (min: number) => (min < 16 * 60 ? 'em_hoda' : 'em_mina')
  const method = () => R.weighted<PaymentMethod>([['cash', 55], ['card', 24], ['wallet', 15], ['bank', 5], ['other', 1]])

  const mark = (p: Patient, tooth: number, c: ToothCondition, at: string, by: string, surfaces: DentalToothCondition['surfaces'] = {}) => {
    const old = teeth.find((t) => t.patientId === p.id && t.tooth === tooth)
    const gone = c === 'extracted' || c === 'missing'
    if (old) {
      if (old.conditions.includes('extracted')) return
      old.conditions = gone ? [c] : [...new Set([...old.conditions.filter((x) => x !== 'caries' && x !== 'follow_up'), c])]
      old.surfaces = gone ? {} : c === 'filling' ? { ...surfaces } : old.surfaces
      if (c !== 'caries') for (const k of Object.keys(old.surfaces) as Surface[]) if (old.surfaces[k] === 'caries') old.surfaces[k] = 'filling'
      old.updatedAt = at
      old.updatedBy = by
      old.history.push({ at, by, conditions: old.conditions, note: '' })
    } else teeth.push({ id: id('th'), patientId: p.id, tooth, conditions: [c], surfaces, note: '', updatedAt: at, updatedBy: by, history: [{ at, by, conditions: [c], note: '' }] })
  }
  const toothFor = (p: Patient, service: string) =>
    isChild(p) ? R.pick([54, 55, 64, 65, 74, 75, 84, 85]) : service === 'sv_sext' ? R.pick([18, 28, 38, 48]) : R.pick([14, 15, 16, 17, 24, 25, 26, 27, 34, 35, 36, 37, 44, 45, 46, 47, 11, 21])
  const SURF: DentalToothCondition['surfaces'][] = [{ O: 'filling' }, { O: 'filling', M: 'filling' }, { O: 'filling', D: 'filling' }]

  const addPayment = (inv: Invoice, day: Day, min: number, amount: number, m: PaymentMethod) => {
    const at = stamp(day, min)
    queue.push({
      at, day, min, run: (shiftId) => {
        const by = desk(min), pid = id('py'), number = seq('payment', 'PAY', 5)
        payments.push({ id: pid, number, invoiceId: inv.id, patientId: inv.patientId, kind: 'payment', amount, method: m, at, employeeId: by, ...(shiftId ? { shiftId } : {}), note: '' })
        transactions.push({ id: id('tx'), number: seq('tx', 'TX', 5), ...(shiftId ? { shiftId } : {}), at, category: 'invoice', direction: 'in', amount, method: m, employeeId: by, description: `تحصيل ${inv.number}`, invoiceId: inv.id, paymentId: pid })
      },
    })
  }
  const addExpense = (day: Day, min: number, category: string, description: string, amount: number, m: PaymentMethod, extra: Partial<Expense> = {}) => {
    const at = stamp(day, min), eid = id('ex')
    queue.push({
      at, day, min, run: (shiftId, by = 'em_reham') => {
        const shift = m === 'cash' && shiftId ? { shiftId } : {}
        const number = seq('expense', 'EXP')
        expenses.push({ id: eid, number, category, description, amount, date: day, method: m, employeeId: by, notes: '', ...shift, ...extra })
        transactions.push({ id: id('tx'), number: seq('tx', 'TX', 5), ...shift, at, category: 'expense', direction: 'out', amount, method: m, employeeId: by, description: `${category}: ${description}`, expenseId: eid })
      },
    })
    return eid
  }
  const addInvoice = (day: Day, min: number, p: Patient, dentistId: string, items: InvoiceItem[], extra: Partial<Invoice> = {}): Invoice => {
    const inv: Invoice = {
      id: id('in'), number: `INV-${day.slice(0, 4)}-${String((counters.invoice = (counters.invoice ?? 0) + 1)).padStart(4, '0')}`, patientId: p.id, dentistId, items, discount: 0, taxRate: 0,
      date: day, dueDate: addDays(day, 14), createdAt: stamp(day, min), cancelled: false, notes: '', ...extra,
    }
    invoices.push(inv)
    return inv
  }
  const line = (s: Treatment, price: number, th: number[], qty = 1): InvoiceItem => ({ id: id('li'), serviceId: s.id, name: s.name, teeth: th, price, qty, discount: 0 })

  // ─── المواعيد والزيارات والفواتير ───
  const busyToday = new Set<string>()
  for (let off = -HISTORY_DAYS; off <= FUTURE_DAYS; off++) {
    const day = addDays(T, off)
    const wd = parseDay(day).getDay()
    for (const d of dentists) {
      if (!d.schedule.days.includes(wd)) continue
      const evening = toMin(d.schedule.from) >= 14 * 60
      const count = off === 0 ? R.int(3, 5) : off > 0 ? (off < 4 ? R.int(1, 3) : R.int(0, 2)) : R.weighted([[0, 2], [1, 4], [2, 5], [3, 2]] as const)
      let min = toMin(d.schedule.from) + (off === 0 ? 0 : R.int(0, 4) * 15)
      const end = toMin(d.schedule.to)
      for (let k = 0; k < count; k++) {
        const service = svc(R.weighted(MIX[d.id]))
        const duration = Math.max(30, Math.ceil(service.minutes / 15) * 15)
        if (min + duration > end) break
        const child = d.id === 'em_nour'
        let p: Patient | undefined
        for (let tries = 0; tries < 12 && !p; tries++) {
          const c = R.pick(patients)
          if (isChild(c) === child && !(off === 0 && busyToday.has(c.id)) && !appointments.some((a) => a.patientId === c.id && a.date === day)) p = c
        }
        if (!p || (off <= 0 && R.chance(child ? 0.12 : 0.15))) p = newPatient(day, child)
        if (off === 0) busyToday.add(p.id)

        const s0 = min, e0 = min + duration
        let status: Appointment['status'] = 'confirmed'
        if (off < 0) status = R.weighted([['completed', 88], ['cancelled', 6], ['no_show', 6]] as const)
        else if (off === 0) {
          if (e0 <= demoMin) status = R.chance(0.92) ? 'completed' : 'no_show'
          else if (s0 <= demoMin) status = 'in_session'
          else if (s0 - demoMin <= 75) status = R.pick(['waiting', 'arrived', 'waiting'] as const)
          else if (R.chance(0.08)) status = 'cancelled'
        } else if (R.chance(0.05)) status = 'cancelled'

        const came = ['completed', 'in_session', 'waiting', 'arrived'].includes(status)
        const a: Appointment = {
          id: id('ap'), number: seq('appointment', 'A'), patientId: p.id, dentistId: d.id, roomId: d.roomIds?.[0] ?? 'rm_1', date: day, start: fromMin(s0), duration,
          type: TYPE[service.category] ?? 'جلسة علاج', status, notes: service.id === 'sv_exam' ? '' : service.name, receptionNotes: '', walkIn: R.chance(0.08),
          ...(came ? { arrivedAt: stamp(day, Math.min(s0 - 12, off === 0 ? demoMin - R.int(4, 25) : s0)) } : {}),
          ...(status === 'completed' || status === 'in_session' ? { startedAt: stamp(day, s0) } : {}),
          ...(status === 'completed' ? { completedAt: stamp(day, e0) } : {}),
        }
        appointments.push(a)

        if (status === 'completed' || status === 'in_session') {
          const n = NOTES[service.id] ?? GENERIC
          const done = status === 'completed'
          const tooth = service.toothResult ? toothFor(p, service.id) : 0
          visits.push({
            id: id('vs'), number: seq('visit', 'V'), patientId: p.id, dentistId: d.id, appointmentId: a.id, date: day, complaint: n.complaint, examination: done ? n.exam : '',
            findings: tooth ? `السن ${tooth}` : '', diagnosis: done ? n.dx : '', treatmentNotes: done ? n.tx : '', recommended: '', instructions: done ? n.care : '',
            followUp: done && R.chance(0.3) ? addDays(day, R.int(7, 21)) : '', status: done ? 'completed' : 'open',
          })
          if (done) {
            const at = stamp(day, e0)
            if (service.toothResult) mark(p, tooth, service.toothResult, at, d.id, service.toothResult === 'filling' ? R.pick(SURF) : {})
            const price = service.id === 'sv_exam' ? d.consultationFee ?? service.price : service.price
            const items = [line(service, price, tooth ? [tooth] : [])]
            if (service.id === 'sv_rct' || service.id === 'sv_impl' || R.chance(0.1)) items.push(line(svc('sv_xray'), svc('sv_xray').price, tooth ? [tooth] : []))
            const sub = items.reduce((x, i) => x + i.price, 0)
            const inv = addInvoice(day, e0, p, d.id, items, { appointmentId: a.id, discount: R.chance(0.1) ? Math.round((sub * 0.1) / 50) * 50 : 0 })
            const { total } = invoiceAmounts(inv)
            const kind = total <= 500 ? 'full' : R.weighted([['full', 80], ['later', 12], ['part', 6], ['none', 2]] as const)
            const payMin = Math.min(e0 + 5, 22 * 60 - 1)
            if (kind === 'full') addPayment(inv, day, payMin, total, method())
            else if (kind !== 'none') {
              const first = Math.round((total * R.pick([0.4, 0.5, 0.6])) / 50) * 50
              addPayment(inv, day, payMin, first, method())
              const later = addDays(day, R.int(5, 14))
              if (kind === 'later' && later < T) addPayment(inv, later, 18 * 60 + R.int(0, 90), round2(total - first), method())
            }
          }
        }
        min = e0 + (evening ? R.pick([0, 15, 15, 30]) : R.pick([0, 0, 15, 30]))
      }
    }
  }

  // ─── مخطط أسنان إضافي ───
  for (const p of patients) {
    if (isChild(p)) { if (R.chance(0.6)) mark(p, R.pick([55, 65, 75, 85]), 'caries', stamp(p.registeredAt < start ? start : p.registeredAt, 700), 'em_nour', { O: 'caries' }); continue }
    const at = stamp(p.registeredAt < start ? start : p.registeredAt, 700)
    const by = 'em_omar'
    const free = [12, 22, 13, 23, 31, 41, 33, 43, 17, 27, 37, 47, 46, 36].filter((n) => !teeth.some((t) => t.patientId === p.id && t.tooth === n))
    const extra: ToothCondition[] = ['caries', ...(R.chance(0.45) ? (['caries'] as const) : []), ...(R.chance(0.3) ? (['missing'] as const) : []), ...(R.chance(0.3) ? (['follow_up'] as const) : []), ...(R.chance(0.25) ? (['crown'] as const) : []), ...(R.chance(0.15) ? (['perio'] as const) : [])]
    for (const c of extra) { const i = R.int(0, free.length - 1); const [t] = free.splice(i, 1); if (t) mark(p, t, c, at, by, c === 'caries' ? R.pick([{ O: 'caries' }, { D: 'caries' }, { M: 'caries', O: 'caries' }] as DentalToothCondition['surfaces'][]) : {}) }
  }

  // حالة عرض غنية للمريض الموجود داخل الجلسة الآن
  const star = appointments.filter((a) => a.date === T && a.status === 'in_session').map((a) => patients.find((p) => p.id === a.patientId)).find((p) => p && !isChild(p))
  if (star) {
    const at = stamp(addDays(T, -20), 720)
    for (const t of teeth.filter((x) => x.patientId === star.id)) t.tooth = -1
    teeth.splice(0, teeth.length, ...teeth.filter((t) => t.tooth !== -1))
    const show: [number, ToothCondition, DentalToothCondition['surfaces']?][] = [[16, 'root_canal'], [16, 'crown'], [26, 'caries', { O: 'caries', M: 'caries' }], [24, 'filling', { O: 'filling', D: 'filling' }], [15, 'filling', { O: 'filling' }], [28, 'missing'], [18, 'missing'], [36, 'implant'], [36, 'crown'], [46, 'root_canal'], [38, 'extracted'], [47, 'filling', { O: 'filling', B: 'filling' }], [11, 'follow_up'], [31, 'perio'], [41, 'perio'], [32, 'perio'], [42, 'perio'], [35, 'caries', { D: 'caries' }]]
    for (const [t, c, s] of show) mark(star, t, c, at, 'em_omar', s)
  }

  // ─── خطط العلاج ───
  const plans: TreatmentPlan[] = []
  const planStatus: PlanStatus[] = ['proposed', 'awaiting', 'approved', 'in_progress', 'in_progress', 'completed', 'in_progress', 'awaiting', 'paused', 'approved', 'completed', 'cancelled']
  const adults = patients.filter((p) => !isChild(p) && p.registeredAt < addDays(T, -30))
  const RECIPES: [string, string[]][] = [
    ['علاج عصب وتركيبة لضرس خلفي', ['sv_rct', 'sv_crown']], ['تأهيل الجزء الخلفي السفلي', ['sv_ext', 'sv_impl', 'sv_crown']], ['خطة تحفظية شاملة', ['sv_scale', 'sv_comp', 'sv_comp', 'sv_fill']],
    ['علاج لثة ومتابعة', ['sv_perio', 'sv_perio', 'sv_clean']], ['تجميل الأسنان الأمامية', ['sv_clean', 'sv_comp', 'sv_white']],
  ]
  for (let i = 0; i < 26; i++) {
    const p = adults[(i * 5) % adults.length]
    const st = planStatus[i % planStatus.length]
    const [title, recipe] = RECIPES[i % RECIPES.length]
    const d = dentists[(i * 3) % dentists.length]
    const created = addDays(T, -R.int(st === 'proposed' || st === 'awaiting' ? 2 : 24, st === 'proposed' || st === 'awaiting' ? 12 : 60))
    const tooth = R.pick([16, 26, 36, 46, 15, 25])
    const plan: TreatmentPlan = {
      id: id('pl'), number: seq('plan', 'TP'), patientId: p.id, dentistId: d.id, title, priority: R.pick(['normal', 'high', 'normal', 'urgent', 'low']), status: st, discount: R.chance(0.4) ? 500 : 0, notes: '', createdAt: created,
      items: recipe.map((r, k) => { const s = svc(r); return { id: id('pi'), serviceId: s.id, name: s.name, teeth: s.toothResult ? [k > 1 && r !== 'sv_crown' ? tooth - 1 : tooth] : [], description: '', price: s.price, qty: 1, discount: 0, minutes: s.minutes, done: false } }),
    }
    const doneCount = st === 'completed' ? plan.items.length : st === 'in_progress' ? Math.max(1, plan.items.length - 1) : st === 'paused' ? 1 : 0
    if (doneCount) {
      const share = Math.round((plan.discount * doneCount) / plan.items.length)
      const day = addDays(created, R.int(2, 9)), min = toMin(d.schedule.from) + 90
      const items: InvoiceItem[] = []
      plan.items.slice(0, doneCount).forEach((it, k) => {
        it.done = true
        it.doneAt = stamp(day, min)
        it.planDiscountShare = k === 0 ? share : 0
        const s = svc(it.serviceId)
        if (s.toothResult) mark(p, it.teeth[0], s.toothResult, it.doneAt, d.id, s.toothResult === 'filling' ? { O: 'filling' } : {})
        items.push({ ...line(s, it.price, it.teeth), planItemId: it.id })
      })
      const inv = addInvoice(day, min, p, d.id, items, { planId: plan.id, discount: share })
      for (const it of plan.items.slice(0, doneCount)) it.invoiceId = inv.id
      const { total } = invoiceAmounts(inv)
      const first = st === 'completed' ? total : Math.round((total * 0.6) / 100) * 100
      addPayment(inv, day, min + 5, first, total > 6000 ? R.pick(['card', 'bank']) : method())
    }
    plans.push(plan)
  }

  // ─── المعامل الخارجية ───
  const labCases: LaboratoryCase[] = []
  const labStatus: LabStatus[] = ['delivered', 'delivered', 'received', 'ready', 'in_progress', 'in_progress', 'sent', 'new']
  const LABS = ['معمل النخبة للتركيبات', 'معمل دقة الأسنان', 'معمل زيركون بلس']
  const crowns = invoices.filter((i) => i.items.some((l) => ['sv_crown', 'sv_fixed', 'sv_rem'].includes(l.serviceId ?? '')))
  crowns.slice(-18).forEach((inv, i, arr) => {
    const st = i < arr.length - 7 ? 'delivered' : labStatus[Math.min(7, i - (arr.length - 7) + 1)]
    const l = inv.items.find((x) => ['sv_crown', 'sv_fixed', 'sv_rem'].includes(x.serviceId ?? '')) as InvoiceItem
    const sent = st === 'delivered' ? addDays(inv.date, 1) : st === 'new' ? '' : addDays(T, -R.int(3, 9))
    const expected = sent ? addDays(sent, 7) : ''
    const cost = l.serviceId === 'sv_rem' ? 1800 : 1100
    const c: LaboratoryCase = {
      id: id('lb'), number: seq('lab', 'LAB'), patientId: inv.patientId, dentistId: inv.dentistId, lab: R.pick(LABS), caseType: l.serviceId === 'sv_rem' ? 'طقم متحرك' : l.serviceId === 'sv_fixed' ? 'جسر ثابت' : 'تلبيسة زيركون', teeth: l.teeth,
      sentAt: sent, expectedAt: expected, deliveredAt: st === 'delivered' && expected && expected <= T ? expected : st === 'received' ? T : '', cost, notes: 'درجة اللون A2', status: st === 'delivered' && expected > T ? 'in_progress' : st,
    }
    if (c.status === 'delivered' && c.deliveredAt) c.expenseId = addExpense(c.deliveredAt, 15 * 60, LAB_CATEGORY, `${c.lab} – ${c.number}`, cost, 'bank', { labCaseId: c.id })
    labCases.push(c)
  })

  // ─── المصروفات الدورية ───
  for (let m = addMonths(start, 0); m <= T; m = addMonths(m, 1)) {
    const on = (d: number) => addDays(m, d - 1)
    const monthly: [number, string, string, number, PaymentMethod][] = [
      [1, 'إيجار', 'إيجار مقر العيادة', 32000, 'bank'], [27, 'رواتب', 'رواتب الموظفين', 58000, 'bank'], [8, 'كهرباء ومياه', 'فاتورة الكهرباء والمياه', R.int(38, 56) * 100, 'card'],
      [12, 'تسويق', 'حملة إعلانات', R.int(5, 9) * 1000, 'card'], [18, 'صيانة', 'صيانة وحدات الأسنان', R.int(12, 30) * 100, 'bank'], [22, 'أدوات أسنان', 'تجديد أدوات', R.int(20, 45) * 100, 'card'],
    ]
    for (const [d, c, t, a, mt] of monthly) if (on(d) >= start && on(d) < T) addExpense(on(d), 13 * 60, c, t, a, mt)
  }
  for (let off = -HISTORY_DAYS; off <= 0; off++) {
    const day = addDays(T, off)
    if (off === 0 || R.chance(0.55)) addExpense(day, isFriday(day) ? 16 * 60 + 30 : R.pick([12 * 60, 18 * 60]), 'مصروفات إدارية', R.pick(['ضيافة وبوفيه', 'أدوات مكتبية', 'مواصلات مندوب', 'مستلزمات نظافة']), R.int(3, 14) * 20, 'cash')
  }

  // ─── المخزون ───
  const inventory: DB['inventory'] = [], movements: DB['movements'] = []
  inventorySeed.forEach(([code, name, category, unit, qty, minQty, price, supplier, exp, location], i) => {
    const it = { id: `iv_${i + 1}`, code, name, category, unit, minQty, price, supplier, expiry: exp === null ? '' : addDays(T, exp), location }
    inventory.push(it)
    const uses = R.int(3, 6), usage = Array.from({ length: uses }, () => R.int(1, Math.max(1, Math.round(minQty / 3))))
    const bought = qty + usage.reduce((a, b) => a + b, 0)
    movements.push({ id: id('mv'), itemId: it.id, type: 'purchase', delta: bought, at: stamp(addDays(T, -60 + (i % 9)), 11 * 60), employeeId: 'em_reham', unitCost: price, note: `توريد من ${supplier}` })
    usage.forEach((u, k) => {
      const v = visits.filter((x) => x.status === 'completed' && x.date > addDays(T, -45 + k * 7) && x.date < T)
      const vis = v.length ? R.pick(v) : undefined
      movements.push({ id: id('mv'), itemId: it.id, type: 'usage', delta: -u, at: stamp(vis?.date ?? addDays(T, -20), 14 * 60), employeeId: 'em_asmaa', ...(vis ? { patientId: vis.patientId, dentistId: vis.dentistId } : {}), note: 'صرف لجلسة علاج' })
    })
  })
  movements.sort((a, b) => a.at.localeCompare(b.at))
  for (const w of [58, 30]) addExpense(addDays(T, -w), 11 * 60 + 30, SUPPLIES_CATEGORY, 'توريد مستلزمات للمخزن', w === 58 ? 24500 : 16800, 'bank')

  // ─── الورديات: توزيع كل الحركات على وردياتها بالترتيب الزمني ───
  const shifts: Shift[] = []
  const slots: { shift: Shift; day: Day; from: number; to: number }[] = []
  for (let off = -HISTORY_DAYS; off <= 0; off++) {
    const day = addDays(T, off)
    const parts: [string, number, number, string][] = isFriday(day) ? [['المسائية', 14 * 60, 22 * 60, 'em_mina']] : [['الصباحية', 10 * 60, 16 * 60, 'em_hoda'], ['المسائية', 16 * 60, 22 * 60, 'em_mina']]
    for (const [name, from, to, who] of parts) {
      if (off === 0 && from > demoMin) continue
      const closed = off < 0 || to <= demoMin
      const shift: Shift = { id: id('sh'), number: seq('shift', 'SH'), register: settings.registers[0], name, employeeId: who, openedAt: stamp(day, from), openingCash: 1000, notes: '', status: closed ? 'closed' : 'open' }
      if (closed) Object.assign(shift, { closedAt: stamp(day, to), closedBy: who, closingNotes: '' })
      shifts.push(shift)
      slots.push({ shift, day, from, to })
    }
  }
  // نقدية مضافة لتغطية المصروفات الدورية تُدفع من البنك، لذلك لا تؤثر على الدرج
  queue.sort((a, b) => a.at.localeCompare(b.at))
  for (const q of queue) {
    if (q.day < start) { q.run(); continue }
    const s = slots.find((x) => x.day === q.day && q.min >= x.from && q.min < x.to) ?? slots.filter((x) => x.day === q.day).at(-1)
    q.run(s?.shift.id, s?.shift.employeeId)
  }
  for (const inv of invoices) {
    const s = slots.find((x) => x.day === inv.date && inv.createdAt >= x.shift.openedAt && (!x.shift.closedAt || inv.createdAt < x.shift.closedAt))
    if (s) inv.shiftId = s.shift.id
  }
  for (const s of shifts) {
    if (s.status !== 'closed') continue
    const cash = transactions.filter((t) => t.shiftId === s.id && t.method === 'cash').reduce((a, t) => a + (t.direction === 'in' ? t.amount : -t.amount), s.openingCash)
    const diff = R.weighted([[0, 85], [-20, 5], [10, 5], [-50, 3], [5, 2]] as const)
    s.countedCash = Math.max(0, round2(cash + diff))
    if (diff) s.closingNotes = diff < 0 ? 'عجز بسيط في الفكة' : 'زيادة فكة'
    if (dayOf(s.openedAt) < addDays(T, -1)) { s.reviewedAt = s.closedAt; s.reviewedBy = 'em_sherif'; s.reviewNote = diff ? 'تمت المراجعة مع الموظف' : '' }
  }

  // ─── روشتات قليلة ───
  const prescriptions: DB['prescriptions'] = visits.filter((v) => v.status === 'completed' && v.date > addDays(T, -20)).filter((_, i) => i % 9 === 0).map((v) => ({
    id: id('rx'), number: seq('rx', 'RX'), patientId: v.patientId, dentistId: v.dentistId, visitId: v.id, date: v.date, notes: 'سجل تجريبي',
    items: [{ drug: 'غسول فم (بيان تجريبي)', dose: 'حسب تقدير الطبيب', frequency: 'مرتين يوميًا', duration: 'أسبوع' }],
  }))

  const db: DB = {
    version: 1, currentUserId: 'em_admin', counters: {}, settings: structuredClone(settings), patients, appointments, employees: structuredClone(employees), treatments: structuredClone(treatments), plans, visits, teeth, prescriptions,
    attachments: [], invoices, payments, shifts, transactions, expenses, inventory, movements, labCases, activity: [], messages: [], readNotifications: [],
  }

  // ─── صرف عمولات الشهر السابق من البنك ───
  const prev = addMonths(T, -1), prevEnd = addDays(addMonths(T, 0), -1)
  if (Number(T.slice(8)) > 5) for (const d of dentists) {
    const { earned } = dentistFinance(db, d.id, { from: prev, to: prevEnd })
    if (earned <= 0) continue
    const amount = Math.floor(earned / 10) * 10, day = addDays(addMonths(T, 0), 4), at = stamp(day, 13 * 60), eid = id('ex')
    expenses.push({ id: eid, number: seq('expense', 'EXP'), category: COMMISSION_CATEGORY, description: `عمولة ${d.name}`, amount, date: day, method: 'bank', employeeId: 'em_reham', notes: '', dentistId: d.id })
    transactions.push({ id: id('tx'), number: seq('tx', 'TX', 5), at, category: 'expense', direction: 'out', amount, method: 'bank', employeeId: 'em_reham', description: `${COMMISSION_CATEGORY}: عمولة ${d.name}`, expenseId: eid })
  }
  transactions.sort((a, b) => a.at.localeCompare(b.at))
  expenses.sort((a, b) => a.date.localeCompare(b.date))

  // ─── سجل النشاط: من سجلات اليوم وأمس الفعلية ───
  const pn = (i: string) => patients.find((p) => p.id === i)?.name ?? ''
  const log: Omit<DB['activity'][number], 'id'>[] = []
  const y = addDays(T, -1)
  for (const p of payments) if (dayOf(p.at) >= y) log.push({ at: p.at, type: 'billing', text: `تحصيل ${p.amount.toLocaleString('en-US')} ج.م من ${pn(p.patientId)}`, employeeId: p.employeeId, link: `/billing/${p.invoiceId}` })
  for (const a of appointments) if (a.arrivedAt && a.date === T) log.push({ at: a.arrivedAt, type: 'appointment', text: `وصول المريض ${pn(a.patientId)}`, employeeId: 'em_hoda', link: `/patients/${a.patientId}` })
  for (const s of shifts) if (dayOf(s.openedAt) >= y) { log.push({ at: s.openedAt, type: 'shift', text: `فتح الوردية ${s.number}`, employeeId: s.employeeId, link: `/shifts/${s.id}` }); if (s.closedAt) log.push({ at: s.closedAt, type: 'shift', text: `إغلاق الوردية ${s.number}`, employeeId: s.closedBy ?? s.employeeId, link: `/shifts/${s.id}` }) }
  db.activity = log.sort((a, b) => a.at.localeCompare(b.at)).map((l) => ({ ...l, id: id('lg') }))

  db.counters = Object.fromEntries(Object.entries(counters).filter(([k]) => !k.startsWith('_')))
  return db
}
