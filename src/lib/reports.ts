import type { DB, ID, PaymentMethod } from '../types'
import { stockState } from '../pages/Inventory'
import { byId, dentistFinance, inRange, invoiceTotals, invoicesInRange, itemQty, ledger, lineNet, shiftSummary, sum, txInRange, type Range } from './finance'
import { addDays, ageOf, dayOf, daysBetween, fmtDate, fmtMonth, fmtShort, fmtWeekday, money, num, pct, timeOf, fmtTime, today } from './format'
import { APPT, INVOICE, LAB, METHOD, METHODS, SHIFT } from './status'

export type Kind = 'text' | 'money' | 'num' | 'date' | 'pct'
export type Cell = string | number
export type FilterKey = 'dentist' | 'method' | 'status'
export interface Filters { range: Range; dentist: ID; method: PaymentMethod | ''; status: string }
export interface Result {
  stats: [string, string][]
  chart?: { type: 'bars' | 'ranked'; data: { name: string; full: string; a: number; b?: number }[]; a: string; b?: string; money: boolean }
  cols: [string, Kind][]
  rows: Cell[][]
  totals?: Cell[]
}
export interface Report { id: string; title: string; about: string; filters: FilterKey[]; statuses?: [string, string][]; dated: boolean; run: (db: DB, f: Filters) => Result }
export const show = (v: Cell, k: Kind) => (k === 'money' ? money(Number(v)) : k === 'num' ? num(Number(v)) : k === 'pct' ? pct(Number(v)) : k === 'date' ? fmtDate(String(v)) : String(v || '—'))
const opts = (m: Record<string, { label: string }>) => Object.entries(m).map(([k, v]) => [k, v.label] as [string, string])
const totalsOf = (cols: [string, Kind][], rows: Cell[][]): Cell[] => cols.map(([, k], i) => (i === 0 ? 'الإجمالي' : k === 'money' || k === 'num' ? sum(rows, (r) => Number(r[i])) : ''))
const name = (db: DB, id?: ID) => byId(db.employees, id)?.name ?? '—', patient = (db: DB, id: ID) => byId(db.patients, id)?.name ?? '—'

/** حركات الفترة بعد تطبيق فلتر الطبيب وطريقة الدفع */
const txs = (db: DB, f: Filters) => txInRange(db, f.range).filter((t) => (!f.method || t.method === f.method) && (!f.dentist || byId(db.invoices, t.invoiceId)?.dentistId === f.dentist))
const invs = (db: DB, f: Filters) => invoicesInRange(db, f.range).filter((i) => !f.dentist || i.dentistId === f.dentist)

function revenue(bucket: (d: string) => string, label: (b: string) => [string, string], first: string): Report['run'] {
  return (db, f) => {
    const keys: string[] = []
    for (let d = f.range.from; d <= f.range.to; d = addDays(d, 1)) if (keys.at(-1) !== bucket(d)) keys.push(bucket(d))
    const g = new Map(keys.map((k) => [k, { n: 0, sales: 0, col: 0, ref: 0 }]))
    for (const i of invs(db, f)) { const x = g.get(bucket(i.date)); if (x) { x.n++; x.sales += invoiceTotals(db, i).total } }
    for (const t of txs(db, f)) { const x = g.get(bucket(dayOf(t.at))); if (x) { if (t.category === 'invoice') x.col += t.amount; if (t.category === 'refund') x.ref += t.amount } }
    const used = keys.filter((k) => { const x = g.get(k); return x && (x.n || x.col || x.ref) }), v = (k: string) => g.get(k) as { n: number; sales: number; col: number; ref: number }
    const cols: [string, Kind][] = [[first, 'text'], ['عدد الفواتير', 'num'], ['الإيرادات', 'money'], ['التحصيل', 'money'], ['الاستردادات', 'money'], ['صافي التحصيل', 'money']]
    const rows = used.map((k) => [label(k)[1], v(k).n, v(k).sales, v(k).col, v(k).ref, v(k).col - v(k).ref]).reverse()
    const s = sum(rows, (r) => Number(r[2])), c = sum(rows, (r) => Number(r[5]))
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['الإيرادات', money(s)], ['صافي التحصيل', money(c)], ['عدد الفواتير', num(sum(rows, (r) => Number(r[1])))], ['متوسط الفاتورة', money(rows.length ? s / Math.max(1, sum(rows, (r) => Number(r[1]))) : 0)]], chart: { type: 'bars', money: true, a: 'إيرادات', b: 'صافي التحصيل', data: (keys.length > 62 ? used : keys).map((k) => ({ name: label(k)[0], full: label(k)[1], a: v(k).sales, b: v(k).col - v(k).ref })) } }
  }
}
const count = <T,>(xs: T[], f: (x: T) => string) => { const m = new Map<string, number>(); for (const x of xs) m.set(f(x), (m.get(f(x)) ?? 0) + 1); return m }
const ranked = (m: Map<string, number>, isMoney = false, a = '') => ({ type: 'ranked' as const, money: isMoney, a, data: [...m].sort((x, y) => y[1] - x[1]).slice(0, 10).map(([k, v]) => ({ name: k, full: k, a: v })) })

export const REPORTS: Report[] = [
  { id: 'daily', title: 'الإيرادات اليومية', about: 'الفواتير والتحصيل لكل يوم', dated: true, filters: ['dentist', 'method'], run: revenue((d) => d, (d) => [fmtShort(d), `${fmtWeekday(d)} ${fmtDate(d)}`], 'اليوم') },
  { id: 'monthly', title: 'الإيرادات الشهرية', about: 'تجميع شهري للفواتير والتحصيل', dated: true, filters: ['dentist', 'method'], run: revenue((d) => `${d.slice(0, 7)}-01`, (d) => [fmtMonth(d), fmtMonth(d)], 'الشهر') },
  { id: 'annual', title: 'الإيرادات السنوية', about: 'تجميع سنوي من البيانات المسجلة', dated: true, filters: ['dentist', 'method'], run: revenue((d) => d.slice(0, 4), (d) => [d, d], 'السنة') },
  { id: 'expenses', title: 'المصروفات', about: 'حسب البند وطريقة الدفع', dated: true, filters: ['method'], run: (db, f) => {
    const l = db.expenses.filter((e) => inRange(e.date, f.range) && (!f.method || e.method === f.method)).sort((a, b) => b.date.localeCompare(a.date)), g = new Map<string, number>()
    for (const e of l) g.set(e.category, (g.get(e.category) ?? 0) + e.amount)
    const cols: [string, Kind][] = [['الرقم', 'text'], ['التاريخ', 'date'], ['البند', 'text'], ['البيان', 'text'], ['الطريقة', 'text'], ['المبلغ', 'money']], rows = l.map((e) => [e.number, e.date, e.category, e.description, METHOD[e.method], e.amount]), top = [...g].sort((a, b) => b[1] - a[1])[0]
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['إجمالي المصروفات', money(sum(l, (e) => e.amount))], ['عدد المصروفات', num(l.length)], ['أعلى بند', top ? `${top[0]} (${money(top[1])})` : '—']], chart: ranked(g, true, 'مصروفات') } } },
  { id: 'net', title: 'صافي التشغيل', about: 'صافي التحصيل ناقص المصروفات', dated: true, filters: [], run: (db, f) => {
    const keys = new Set<string>(); for (let d = f.range.from; d <= f.range.to; d = addDays(d, 1)) keys.add(d.slice(0, 7))
    const cols: [string, Kind][] = [['الشهر', 'text'], ['التحصيل', 'money'], ['الاستردادات', 'money'], ['المصروفات', 'money'], ['صافي التشغيل', 'money']], all = txInRange(db, f.range)
    const rows = [...keys].map((k) => { const l = ledger(all.filter((t) => dayOf(t.at).startsWith(k))); return [fmtMonth(`${k}-01`), l.collections, l.refunds, l.expenses, l.net] as Cell[] }).filter((r) => r[1] || r[3]), l = ledger(all)
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['صافي التحصيل', money(l.netCollections)], ['المصروفات', money(l.expenses)], ['صافي التشغيل', money(l.net)], ['نسبة الصافي', l.netCollections ? pct((l.net / l.netCollections) * 100) : '—']], chart: { type: 'bars', money: true, a: 'صافي التحصيل', b: 'مصروفات', data: rows.map((r) => ({ name: String(r[0]), full: String(r[0]), a: Number(r[1]) - Number(r[2]), b: Number(r[3]) })) } } } },
  { id: 'patients', title: 'تسجيل المرضى', about: 'المرضى الجدد وفئاتهم العمرية', dated: true, filters: [], run: (db, f) => {
    const l = db.patients.filter((p) => inRange(p.registeredAt, f.range)).sort((a, b) => b.number.localeCompare(a.number)), band = (n: number) => (n < 13 ? 'أطفال حتى 12' : n < 18 ? 'من 13 إلى 17' : n < 40 ? 'من 18 إلى 39' : n < 60 ? 'من 40 إلى 59' : '60 فأكثر')
    return { cols: [['الملف', 'text'], ['الاسم', 'text'], ['الهاتف', 'text'], ['النوع', 'text'], ['العمر', 'num'], ['العنوان', 'text'], ['تاريخ التسجيل', 'date']], rows: l.map((p) => [p.number, p.name, p.phone, p.gender === 'male' ? 'ذكر' : 'أنثى', ageOf(p.birthDate), p.address, p.registeredAt]), stats: [['مرضى جدد', num(l.length)], ['ذكور', num(l.filter((p) => p.gender === 'male').length)], ['إناث', num(l.filter((p) => p.gender === 'female').length)], ['متوسط يومي', num(l.length / (daysBetween(f.range.from, f.range.to) + 1))]], chart: ranked(count(l, (p) => band(ageOf(p.birthDate))), false, 'مرضى') } } },
  { id: 'appointments', title: 'المواعيد', about: 'الحضور والإلغاء والغياب', dated: true, filters: ['dentist', 'status'], statuses: opts(APPT), run: (db, f) => {
    const l = db.appointments.filter((a) => inRange(a.date, f.range) && (!f.dentist || a.dentistId === f.dentist) && (!f.status || a.status === f.status)).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)), n = (s: string) => l.filter((a) => a.status === s).length, past = n('completed') + n('no_show')
    return { cols: [['الرقم', 'text'], ['التاريخ', 'date'], ['الوقت', 'text'], ['المريض', 'text'], ['الطبيب', 'text'], ['النوع', 'text'], ['الحالة', 'text']], rows: l.map((a) => [a.number, a.date, fmtTime(a.start), patient(db, a.patientId), name(db, a.dentistId), a.type, APPT[a.status].label]), stats: [['المواعيد', num(l.length)], ['مكتملة', num(n('completed'))], ['ملغاة', num(n('cancelled'))], ['نسبة الحضور', past ? pct((n('completed') / past) * 100) : '—']], chart: ranked(count(l, (a) => APPT[a.status].label), false, 'مواعيد') } } },
  { id: 'dentists', title: 'أداء الأطباء', about: 'الجلسات والإيراد والعمولة', dated: true, filters: ['dentist'], run: (db, f) => {
    const cols: [string, Kind][] = [['الطبيب', 'text'], ['التخصص', 'text'], ['المواعيد', 'num'], ['مكتملة', 'num'], ['الإيراد', 'money'], ['المحصّل', 'money'], ['العمولة', 'money'], ['المصروف منها', 'money']]
    const rows = db.employees.filter((e) => e.role === 'dentist' && (!f.dentist || e.id === f.dentist)).map((d) => { const ap = db.appointments.filter((a) => a.dentistId === d.id && inRange(a.date, f.range)), x = dentistFinance(db, d.id, f.range); return [d.name, d.specialty ?? '', ap.length, ap.filter((a) => a.status === 'completed').length, x.billed, x.collected, x.earned, x.paidOut] as Cell[] }).sort((a, b) => Number(b[4]) - Number(a[4]))
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['إجمالي الإيراد', money(sum(rows, (r) => Number(r[4])))], ['جلسات مكتملة', num(sum(rows, (r) => Number(r[3])))], ['عمولات مستحقة عن الفترة', money(sum(rows, (r) => Number(r[6])))]], chart: ranked(new Map(rows.map((r) => [String(r[0]), Number(r[4])])), true, 'إيراد') } } },
  { id: 'services', title: 'الخدمات العلاجية', about: 'الأكثر طلبًا والأعلى إيرادًا', dated: true, filters: ['dentist'], run: (db, f) => {
    const g = new Map<string, { n: number; v: number; c: string }>()
    for (const i of invs(db, f)) for (const l of i.items) { const x = g.get(l.name) ?? { n: 0, v: 0, c: byId(db.treatments, l.serviceId)?.category ?? 'أخرى' }; x.n += l.qty; x.v += lineNet(l); g.set(l.name, x) }
    const all = sum([...g.values()], (x) => x.v), cols: [string, Kind][] = [['الخدمة', 'text'], ['التصنيف', 'text'], ['العدد', 'num'], ['الإيراد قبل خصم الفاتورة', 'money'], ['النسبة', 'pct']], rows = [...g].sort((a, b) => b[1].v - a[1].v).map(([k, x]) => [k, x.c, x.n, x.v, all ? (x.v / all) * 100 : 0])
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['خدمات مقدمة', num(sum(rows, (r) => Number(r[2])))], ['إيراد الخدمات', money(all)], ['الأعلى إيرادًا', String(rows[0]?.[0] ?? '—')]], chart: ranked(new Map([...g].map(([k, x]) => [k, x.v])), true, 'إيراد') } } },
  { id: 'outstanding', title: 'الأرصدة المستحقة', about: 'فواتير لم تُسدد بالكامل', dated: true, filters: ['dentist', 'status'], statuses: opts(INVOICE).filter(([k]) => k === 'partial' || k === 'unpaid'), run: (db, f) => {
    const T = today(), l = invs(db, f).map((i) => ({ i, t: invoiceTotals(db, i) })).filter((x) => x.t.remaining > 0 && (!f.status || x.t.status === f.status)).sort((a, b) => b.t.remaining - a.t.remaining), age = (d: string) => { const n = daysBetween(d, T); return n <= 0 ? 'لم يحن استحقاقها' : n <= 30 ? 'متأخرة حتى 30 يومًا' : 'متأخرة أكثر من 30 يومًا' }, g = new Map<string, number>()
    for (const x of l) g.set(age(x.i.dueDate), (g.get(age(x.i.dueDate)) ?? 0) + x.t.remaining)
    const cols: [string, Kind][] = [['الفاتورة', 'text'], ['المريض', 'text'], ['الهاتف', 'text'], ['الاستحقاق', 'date'], ['الإجمالي', 'money'], ['المدفوع', 'money'], ['المتبقي', 'money']], rows = l.map(({ i, t }) => [i.number, patient(db, i.patientId), byId(db.patients, i.patientId)?.phone ?? '', i.dueDate, t.total, t.paid, t.remaining])
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['إجمالي المستحق', money(sum(l, (x) => x.t.remaining))], ['عدد الفواتير', num(l.length)], ['عدد المرضى', num(new Set(l.map((x) => x.i.patientId)).size)], ['تجاوزت الاستحقاق', money(sum(l.filter((x) => x.i.dueDate < T), (x) => x.t.remaining))]], chart: ranked(g, true, 'مستحق') } } },
  { id: 'methods', title: 'طرق الدفع', about: 'توزيع التحصيل على كل طريقة', dated: true, filters: ['dentist', 'method'], run: (db, f) => {
    const t = txs(db, f), cols: [string, Kind][] = [['الطريقة', 'text'], ['عدد العمليات', 'num'], ['التحصيل', 'money'], ['الاستردادات', 'money'], ['الصافي', 'money']], l = ledger(t)
    const rows = METHODS.filter((m) => !f.method || m === f.method).map((m) => { const x = t.filter((y) => y.method === m), a = sum(x.filter((y) => y.category === 'invoice'), (y) => y.amount), b = sum(x.filter((y) => y.category === 'refund'), (y) => y.amount); return [METHOD[m], x.filter((y) => y.category === 'invoice').length, a, b, a - b] as Cell[] })
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['التحصيل', money(l.collections)], ['نسبة النقدي', l.collections ? pct((l.methods.cash / l.collections) * 100) : '—'], ['الاستردادات', money(l.refunds)]], chart: ranked(new Map(rows.map((r) => [String(r[0]), Number(r[2])])), true, 'تحصيل') } } },
  { id: 'shifts', title: 'إغلاق الورديات', about: 'المتوقع والفعلي وفروق النقدية', dated: true, filters: ['status'], statuses: opts(SHIFT), run: (db, f) => {
    const l = db.shifts.filter((s) => inRange(dayOf(s.openedAt), f.range) && (!f.status || s.status === f.status)).sort((a, b) => b.openedAt.localeCompare(a.openedAt)).map((s) => ({ s, x: shiftSummary(db, s) })), d = (n?: number) => n ?? 0, g = new Map<string, number>()
    for (const { s, x } of l) if (s.status === 'closed') { const k = !x.difference ? 'مطابقة' : x.difference < 0 ? 'بها عجز' : 'بها زيادة'; g.set(k, (g.get(k) ?? 0) + 1) }
    const cols: [string, Kind][] = [['الوردية', 'text'], ['التاريخ', 'date'], ['الفتح', 'text'], ['الموظف', 'text'], ['الافتتاحي', 'money'], ['المتوقع', 'money'], ['الفعلي', 'money'], ['الفرق', 'money'], ['التحصيل', 'money'], ['الحالة', 'text']], rows = l.map(({ s, x }) => [s.number, dayOf(s.openedAt), fmtTime(timeOf(s.openedAt)), name(db, s.employeeId), s.openingCash, x.expected, s.countedCash ?? 0, d(x.difference), x.collections, SHIFT[s.status].label])
    return { cols, rows, stats: [['عدد الورديات', num(l.length)], ['إجمالي التحصيل', money(sum(l, (y) => y.x.collections))], ['إجمالي العجز', money(sum(l, (y) => Math.min(0, d(y.x.difference))))], ['إجمالي الزيادة', money(sum(l, (y) => Math.max(0, d(y.x.difference))))]], chart: ranked(g, false, 'ورديات') } } },
  { id: 'inventory', title: 'المخزون', about: 'الأرصدة الحالية وقيمتها، والصرف في الفترة', dated: true, filters: ['status'], statuses: [['ok', 'متوفر'], ['low', 'منخفض'], ['out', 'نفد'], ['expiring', 'صلاحية قريبة'], ['expired', 'منتهي الصلاحية']], run: (db, f) => {
    const l = db.inventory.map((i) => { const q = itemQty(db, i.id), mv = db.movements.filter((m) => m.itemId === i.id && inRange(dayOf(m.at), f.range)); return { i, q, st: stockState(q, i), used: -sum(mv.filter((m) => m.type === 'usage'), (m) => m.delta), got: sum(mv.filter((m) => m.type === 'purchase'), (m) => m.delta) } }).filter((x) => !f.status || x.st.key === f.status), g = new Map<string, number>()
    for (const x of l) g.set(x.i.category, (g.get(x.i.category) ?? 0) + x.q * x.i.price)
    const cols: [string, Kind][] = [['الكود', 'text'], ['الصنف', 'text'], ['الرصيد', 'num'], ['الحد الأدنى', 'num'], ['مشتريات الفترة', 'num'], ['صرف الفترة', 'num'], ['القيمة', 'money'], ['الصلاحية', 'date'], ['الحالة', 'text']], rows = l.map((x) => [x.i.code, x.i.name, x.q, x.i.minQty, x.got, x.used, x.q * x.i.price, x.i.expiry, x.st.label])
    return { cols, rows, stats: [['قيمة المخزون', money(sum(l, (x) => x.q * x.i.price))], ['الأصناف', num(l.length)], ['تحت الحد الأدنى', num(l.filter((x) => x.q <= x.i.minQty).length)]], chart: ranked(g, true, 'قيمة') } } },
  { id: 'lab', title: 'حالات المعامل', about: 'حسب تاريخ الإرسال', dated: true, filters: ['dentist', 'status'], statuses: opts(LAB), run: (db, f) => {
    const l = db.labCases.filter((c) => inRange(c.sentAt || today(), f.range) && (!f.dentist || c.dentistId === f.dentist) && (!f.status || c.status === f.status)).sort((a, b) => b.number.localeCompare(a.number)), cols: [string, Kind][] = [['الحالة', 'text'], ['المريض', 'text'], ['المعمل', 'text'], ['النوع', 'text'], ['الإرسال', 'date'], ['المتوقع', 'date'], ['الفعلي', 'date'], ['التكلفة', 'money'], ['السداد', 'text'], ['المرحلة', 'text']]
    const rows = l.map((c) => [c.number, patient(db, c.patientId), c.lab, c.caseType, c.sentAt, c.expectedAt, c.deliveredAt, c.cost, c.expenseId ? 'مسددة' : 'غير مسددة', LAB[c.status].label])
    return { cols, rows, totals: totalsOf(cols, rows), stats: [['عدد الحالات', num(l.length)], ['التكلفة', money(sum(l, (c) => c.cost))], ['غير مسدد', money(sum(l.filter((c) => !c.expenseId), (c) => c.cost))]], chart: ranked(count(l, (c) => c.lab), false, 'حالات') } } },
]
