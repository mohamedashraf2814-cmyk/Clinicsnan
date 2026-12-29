import type { DB, Expense, ID, Invoice, Payment, PaymentMethod, Shift, ShiftTransaction, TxCategory } from '../types'
import { byId, invoiceAmounts, invoiceTotals, itemQty, shiftSummary } from '../lib/finance'
import { dayOf, money, now, round2, today, uid } from '../lib/format'
import { SUPPLIES_CATEGORY } from '../lib/status'
import { commit, currentUser, find, getDB, log, nextNumber } from '../store/db'
import type { InventoryItem, InventoryMovement } from '../types'

export const openShifts = (db: DB = getDB()) => db.shifts.filter((s) => s.status === 'open')
/** النقدي يحتاج وردية مفتوحة دائمًا؛ غير النقدي يُنسب لها إن وُجدت */
const resolveShift = (method: PaymentMethod, shiftId?: ID): ID | undefined => {
  const open = openShifts()
  const s = shiftId ? open.find((x) => x.id === shiftId) : open[0]
  if (shiftId && !s) throw new Error('الوردية المختارة مغلقة')
  if (!s && method === 'cash') throw new Error('افتح وردية أولًا لتسجيل حركة نقدية')
  return s?.id
}
const addTx = (d: DB, t: Omit<ShiftTransaction, 'id' | 'number' | 'employeeId' | 'at'>) => {
  const id = uid('tx')
  d.transactions.push({ ...t, id, number: nextNumber(d, 'tx', 'TX', 5), at: now(), employeeId: d.currentUserId })
  return id
}
const lockedShift = (db: DB, id?: ID) => byId(db.shifts, id)?.status === 'closed'
const availableCash = (shiftId?: ID) => { const s = byId(getDB().shifts, shiftId); return s ? shiftSummary(getDB(), s).expected : 0 }
const requireCash = (method: PaymentMethod, amount: number, shiftId?: ID, credit = 0) => {
  if (method === 'cash' && amount > availableCash(shiftId) + credit) throw new Error(`رصيد الدرج ${money(availableCash(shiftId) + credit)} لا يكفي`)
}

// ─── الفواتير ───
export type InvoiceInput = Pick<Invoice, 'patientId' | 'dentistId' | 'items' | 'discount' | 'date' | 'dueDate' | 'notes'> & Partial<Pick<Invoice, 'planId' | 'appointmentId' | 'taxRate'>>
export const newInvoice = (d: DB, i: InvoiceInput): ID => {
  const id = uid('in')
  const n = nextNumber(d, 'invoice', `INV-${i.date.slice(0, 4)}`)
  const shift = d.shifts.find((s) => s.status === 'open')
  d.invoices.push({ taxRate: d.settings.taxEnabled ? d.settings.taxRate : 0, ...i, id, number: n, createdAt: now(), cancelled: false, ...(shift ? { shiftId: shift.id } : {}) })
  log(d, 'billing', `فاتورة ${n} لـ ${find(d.patients, i.patientId).name}`, `/billing/${id}`)
  return id
}
export function saveInvoice(i: InvoiceInput, id?: ID): ID {
  if (!i.items.length) throw new Error('أضف بندًا واحدًا على الأقل')
  if (!id) return commit((d) => newInvoice(d, i))
  const old = byId(getDB().invoices, id)
  if (!old) throw new Error('الفاتورة غير موجودة')
  if (lockedShift(getDB(), old.shiftId)) throw new Error('الفاتورة تابعة لوردية مغلقة ولا يمكن تعديلها')
  const { paid } = invoiceTotals(getDB(), old)
  const { total } = invoiceAmounts({ ...old, ...i })
  if (total < paid) throw new Error(`إجمالي الفاتورة لا يقل عن المدفوع (${money(paid)})`)
  commit((d) => {
    Object.assign(find(d.invoices, id), i)
    // بند خطة حُذف من الفاتورة يعود متاحًا للفوترة
    for (const p of d.plans) for (const it of p.items) if (it.invoiceId === id && !i.items.some((l) => l.planItemId === it.id)) { delete it.invoiceId; delete it.planDiscountShare }
    log(d, 'billing', `تعديل ${old.number}`, `/billing/${id}`)
  })
  return id
}
export function cancelInvoice(id: ID) {
  const inv = byId(getDB().invoices, id)
  if (!inv) return
  if (invoiceTotals(getDB(), inv).paid > 0) throw new Error('استرد المبلغ المدفوع أولًا ثم ألغِ الفاتورة')
  if (lockedShift(getDB(), inv.shiftId)) throw new Error('الفاتورة تابعة لوردية مغلقة ولا يمكن إلغاؤها')
  commit((d) => { find(d.invoices, id).cancelled = true; log(d, 'billing', `إلغاء ${inv.number}`, `/billing/${id}`) })
}

export function addPayment(p: { invoiceId: ID; amount: number; method: PaymentMethod; kind?: Payment['kind']; note?: string; shiftId?: ID }): ID {
  const db = getDB(), inv = byId(db.invoices, p.invoiceId)
  if (!inv || inv.cancelled) throw new Error('الفاتورة ملغاة أو غير موجودة')
  const amount = round2(p.amount), t = invoiceTotals(db, inv), kind = p.kind ?? 'payment'
  if (!(amount > 0)) throw new Error('اكتب مبلغًا أكبر من صفر')
  if (kind === 'payment' && amount > t.remaining) throw new Error(`المبلغ أكبر من المتبقي (${money(t.remaining)})`)
  if (kind === 'refund' && amount > t.paid) throw new Error(`المبلغ أكبر من المدفوع (${money(t.paid)})`)
  const shiftId = resolveShift(p.method, p.shiftId)
  if (kind === 'refund') requireCash(p.method, amount, shiftId)
  return commit((d) => {
    const id = uid('py'), who = find(d.patients, inv.patientId).name, shift = shiftId ? { shiftId } : {}
    d.payments.push({ id, number: nextNumber(d, 'payment', 'PAY', 5), invoiceId: inv.id, patientId: inv.patientId, kind, amount, method: p.method, at: now(), employeeId: d.currentUserId, note: p.note ?? '', ...shift })
    addTx(d, { ...shift, category: kind === 'refund' ? 'refund' : 'invoice', direction: kind === 'refund' ? 'out' : 'in', amount, method: p.method, description: `${kind === 'refund' ? 'استرداد' : 'تحصيل'} ${inv.number} – ${who}`, invoiceId: inv.id, paymentId: id })
    log(d, 'billing', `${kind === 'refund' ? 'استرداد' : 'تحصيل'} ${money(amount)} ${kind === 'refund' ? 'إلى' : 'من'} ${who}`, `/billing/${inv.id}`)
    return id
  })
}

// ─── الورديات ───
export const canRunShifts = () => ['receptionist', 'accountant', 'manager', 'admin'].includes(currentUser().role)
export const canReviewShifts = () => ['manager', 'admin'].includes(currentUser().role)
export function openShift(s: Pick<Shift, 'register' | 'name' | 'employeeId' | 'openingCash' | 'notes'>): ID {
  if (!canRunShifts()) throw new Error('دورك الحالي لا يسمح بفتح وردية')
  const active = openShifts().find((x) => x.register === s.register)
  if (active) throw new Error(`${s.register} عليها وردية مفتوحة بالفعل (${active.number})`)
  if (!(s.openingCash >= 0)) throw new Error('الرصيد الافتتاحي لا يقل عن صفر')
  return commit((d) => {
    const id = uid('sh'), number = nextNumber(d, 'shift', 'SH')
    d.shifts.push({ ...s, id, number, openedAt: now(), status: 'open' })
    log(d, 'shift', `فتح الوردية ${number} برصيد ${money(s.openingCash)}`, `/shifts/${id}`)
    return id
  })
}
export function closeShift(id: ID, c: { countedCash: number; closedBy: ID; closingNotes: string }) {
  if (!canRunShifts()) throw new Error('دورك الحالي لا يسمح بإغلاق وردية')
  const s = byId(getDB().shifts, id)
  if (!s || s.status === 'closed') throw new Error('الوردية مغلقة بالفعل')
  if (!(c.countedCash >= 0)) throw new Error('اكتب النقدية الفعلية')
  const diff = round2(c.countedCash - shiftSummary(getDB(), s).expected)
  if (diff && !c.closingNotes.trim()) throw new Error('يوجد فرق في النقدية، اكتب سببه في ملاحظات الإغلاق')
  commit((d) => {
    Object.assign(find(d.shifts, id), c, { status: 'closed', closedAt: now() })
    log(d, 'shift', `إغلاق الوردية ${s.number}${diff ? ` بفرق ${money(diff)}` : ' بدون فروق'}`, `/shifts/${id}`)
  })
}
export function reviewShift(id: ID, note: string) {
  if (!canReviewShifts()) throw new Error('مراجعة الورديات متاحة للمدير فقط')
  commit((d) => { const s = find(d.shifts, id); s.reviewedAt = now(); s.reviewedBy = d.currentUserId; s.reviewNote = note; log(d, 'shift', `مراجعة الوردية ${s.number}`, `/shifts/${id}`) })
}
export function addMovement(m: { shiftId: ID; direction: 'in' | 'out'; amount: number; method: PaymentMethod; description: string }) {
  if (!(m.amount > 0)) throw new Error('اكتب مبلغًا أكبر من صفر')
  if (!m.description.trim()) throw new Error('اكتب بيان الحركة')
  resolveShift(m.method, m.shiftId)
  if (m.direction === 'out') requireCash(m.method, m.amount, m.shiftId)
  commit((d) => { addTx(d, { ...m, amount: round2(m.amount), category: (m.direction === 'in' ? 'other_in' : 'other_out') satisfies TxCategory }); log(d, 'shift', `${m.direction === 'in' ? 'وارد' : 'منصرف'} ${money(m.amount)}: ${m.description}`, `/shifts/${m.shiftId}`) })
}

// ─── المصروفات ───
export type ExpenseInput = Pick<Expense, 'category' | 'description' | 'amount' | 'date' | 'method' | 'notes'> & Partial<Pick<Expense, 'shiftId' | 'dentistId' | 'labCaseId' | 'movementId' | 'employeeId'>>
/** المصروف بتاريخ سابق يُسجَّل خارج الوردية ولا يكون نقديًا */
const expenseStamp = (date: string) => (date === today() ? now() : new Date(`${date}T12:00:00`).toISOString())
const checkExpense = (e: ExpenseInput) => {
  if (!(e.amount > 0)) throw new Error('اكتب مبلغًا أكبر من صفر')
  if (e.date > today()) throw new Error('لا يمكن تسجيل مصروف بتاريخ قادم')
  if (e.method === 'cash' && e.date !== today()) throw new Error('المصروف النقدي يُسجَّل في يومه لأنه يخصم من درج الوردية')
}
export function createExpense(e: ExpenseInput): ID {
  checkExpense(e)
  const shiftId = e.date === today() ? resolveShift(e.method, e.shiftId) : undefined
  requireCash(e.method, e.amount, shiftId)
  return commit((d) => {
    const id = uid('ex')
    const { shiftId: _, ...rest } = e
    const clean = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as unknown as ExpenseInput
    const x: Expense = { employeeId: d.currentUserId, ...clean, id, amount: round2(e.amount), number: nextNumber(d, 'expense', 'EXP'), ...(shiftId ? { shiftId } : {}) }
    d.expenses.push(x)
    const tx = addTx(d, { ...(shiftId ? { shiftId } : {}), category: 'expense', direction: 'out', amount: x.amount, method: e.method, description: `${e.category}: ${e.description}`, expenseId: id })
    find(d.transactions, tx).at = expenseStamp(e.date)
    log(d, 'expense', `مصروف ${money(x.amount)}: ${e.description || e.category}`, '/accounting?tab=expenses')
    return id
  })
}
export const expenseLocked = (e: Expense) => lockedShift(getDB(), e.shiftId)
export function updateExpense(id: ID, e: ExpenseInput) {
  const old = byId(getDB().expenses, id)
  if (!old) return
  if (expenseLocked(old)) throw new Error('المصروف داخل وردية مغلقة ولا يمكن تعديله')
  checkExpense(e)
  const shiftId = e.date === today() ? resolveShift(e.method, old.shiftId) : undefined
  requireCash(e.method, e.amount, shiftId, old.method === 'cash' && old.shiftId === shiftId ? old.amount : 0)
  commit((d) => {
    const x = find(d.expenses, id)
    Object.assign(x, { category: e.category, description: e.description, amount: round2(e.amount), date: e.date, method: e.method, notes: e.notes })
    if (shiftId) x.shiftId = shiftId; else delete x.shiftId
    const t = d.transactions.find((y) => y.expenseId === id)
    if (t) {
      Object.assign(t, { amount: x.amount, method: x.method, description: `${x.category}: ${x.description}` })
      if (dayOf(t.at) !== x.date) t.at = expenseStamp(x.date)
      if (shiftId) t.shiftId = shiftId; else delete t.shiftId
    }
    log(d, 'expense', `تعديل ${x.number}`, '/accounting?tab=expenses')
  })
}
export function deleteExpense(id: ID) {
  const e = byId(getDB().expenses, id)
  if (!e) return
  if (expenseLocked(e)) throw new Error('المصروف داخل وردية مغلقة ولا يمكن حذفه')
  commit((d) => {
    d.expenses = d.expenses.filter((x) => x.id !== id)
    d.transactions = d.transactions.filter((x) => x.expenseId !== id)
    for (const c of d.labCases) if (c.expenseId === id) delete c.expenseId
    log(d, 'expense', `حذف ${e.number}`, '/accounting?tab=expenses')
  })
}

// ─── المخزون ───
export const saveItem = (i: Omit<InventoryItem, 'id'>, id?: ID, openingQty = 0) => {
  if (getDB().inventory.some((x) => x.id !== id && x.code.trim().toLowerCase() === i.code.trim().toLowerCase())) throw new Error('كود الصنف مستخدم بالفعل')
  return commit((d) => {
    if (id) { Object.assign(find(d.inventory, id), i); return id }
    const nid = uid('iv')
    d.inventory.push({ ...i, id: nid })
    if (openingQty > 0) d.movements.push({ id: uid('mv'), itemId: nid, type: 'adjust', delta: openingQty, at: now(), employeeId: d.currentUserId, note: 'رصيد افتتاحي' })
    log(d, 'inventory', `إضافة صنف ${i.name}`, '/inventory')
    return nid
  })
}
export function addStock(m: Pick<InventoryMovement, 'itemId' | 'type' | 'delta' | 'note'> & Partial<Pick<InventoryMovement, 'patientId' | 'dentistId' | 'unitCost'>>, expense?: { method: PaymentMethod }) {
  const db = getDB(), item = byId(db.inventory, m.itemId)
  if (!item) throw new Error('الصنف غير موجود')
  if (!m.delta) throw new Error('اكتب كمية')
  const qty = itemQty(db, m.itemId)
  if (qty + m.delta < 0) throw new Error(`الرصيد المتاح ${qty} ${item.unit} فقط`)
  const id = uid('mv')
  if (expense && m.unitCost) createExpense({ category: SUPPLIES_CATEGORY, description: `شراء ${item.name} (${m.delta} ${item.unit})`, amount: round2(m.delta * m.unitCost), date: today(), method: expense.method, notes: '', movementId: id })
  commit((d) => {
    d.movements.push({ ...m, id, at: now(), employeeId: d.currentUserId })
    if (m.type === 'purchase' && m.unitCost) find(d.inventory, m.itemId).price = m.unitCost
    log(d, 'inventory', `${m.type === 'purchase' ? 'شراء' : m.type === 'usage' ? 'صرف' : 'تسوية'} ${item.name}: ${m.delta > 0 ? '+' : ''}${m.delta}`, '/inventory')
  })
}
export const deleteItem = (id: ID) => commit((d) => { d.inventory = d.inventory.filter((i) => i.id !== id); d.movements = d.movements.filter((m) => m.itemId !== id) })
