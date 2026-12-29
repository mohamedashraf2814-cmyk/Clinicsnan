import type { DB, Day, Expense, ID, Invoice, InvoiceStatus, Payment, PaymentMethod, PlanItem, Shift, ShiftTransaction, TreatmentPlan } from '../types'
import { dayOf, round2 } from './format'
import { COMMISSION_CATEGORY } from './status'

/** كل الحسابات المالية في التطبيق تمر من هنا. لا تجمع مبالغ يدويًا داخل الصفحات. */

export const sum = <T>(xs: readonly T[], f: (x: T) => number) => round2(xs.reduce((a, x) => a + f(x), 0))

const cache = new WeakMap<object, Map<string, Map<string, unknown[]>>>()
/** فهرسة مصفوفة بمفتاح مع حفظ النتيجة طالما لم تتغير المصفوفة */
export function indexBy<T extends object>(xs: readonly T[], key: keyof T & string): Map<string, T[]> {
  let byKey = cache.get(xs)
  if (!byKey) cache.set(xs, (byKey = new Map()))
  let idx = byKey.get(key) as Map<string, T[]> | undefined
  if (!idx) {
    idx = new Map()
    for (const x of xs) {
      const k = String(x[key] ?? '')
      const list = idx.get(k)
      if (list) list.push(x)
      else idx.set(k, [x])
    }
    byKey.set(key, idx as Map<string, unknown[]>)
  }
  return idx
}
export const byId = <T extends { id: ID }>(xs: readonly T[], id?: ID): T | undefined => (id ? indexBy(xs, 'id').get(id)?.[0] : undefined)

export const lineNet = (i: { price: number; qty: number; discount: number }) => round2(Math.max(0, i.price * i.qty - i.discount))

export const invoiceAmounts = (inv: Pick<Invoice, 'items' | 'discount' | 'taxRate'>) => {
  const subtotal = sum(inv.items, lineNet)
  const discount = Math.min(inv.discount, subtotal)
  const tax = round2(((subtotal - discount) * inv.taxRate) / 100)
  return { subtotal, discount, tax, total: round2(subtotal - discount + tax) }
}

const signed = (p: Payment) => (p.kind === 'refund' ? -p.amount : p.amount)

export function invoiceTotals(db: Pick<DB, 'payments'>, inv: Invoice) {
  const a = invoiceAmounts(inv)
  const paid = sum(indexBy(db.payments, 'invoiceId').get(inv.id) ?? [], signed)
  const remaining = inv.cancelled ? 0 : round2(a.total - paid)
  const status: InvoiceStatus = inv.cancelled ? 'cancelled' : remaining <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid'
  return { ...a, paid, remaining, status }
}

export function patientBalance(db: Pick<DB, 'payments' | 'invoices'>, patientId: ID) {
  const list = (indexBy(db.invoices, 'patientId').get(patientId) ?? []).filter((i) => !i.cancelled).map((i) => invoiceTotals(db, i))
  return { billed: sum(list, (t) => t.total), paid: sum(list, (t) => t.paid), remaining: sum(list, (t) => t.remaining) }
}

export const planItemNet = (i: PlanItem) => lineNet(i)

/** الإجراء مفوتر فقط إذا كانت فاتورته قائمة وغير ملغاة */
export const isInvoiced = (db: Pick<DB, 'invoices'>, i: PlanItem) => {
  const inv = byId(db.invoices, i.invoiceId)
  return !!inv && !inv.cancelled
}

export function planTotals(db: Pick<DB, 'payments' | 'invoices'>, plan: TreatmentPlan) {
  const total = sum(plan.items, (i) => i.price * i.qty)
  const net0 = sum(plan.items, planItemNet)
  const net = round2(Math.max(0, net0 - plan.discount))
  const invoices = (indexBy(db.invoices, 'planId').get(plan.id) ?? []).filter((i) => !i.cancelled)
  const paid = sum(invoices, (i) => invoiceTotals(db, i).paid)
  const done = plan.items.filter((i) => i.done).length
  return {
    total, discount: round2(total - net), net, paid,
    remaining: round2(Math.max(0, net - paid)),
    invoiced: sum(invoices, (i) => invoiceTotals(db, i).total),
    minutes: plan.items.reduce((a, i) => a + i.minutes * i.qty, 0),
    done, progress: plan.items.length ? Math.round((done / plan.items.length) * 100) : 0,
  }
}

/** توزيع خصم الخطة على الإجراءات المفوترة؛ آخر دفعة تأخذ الباقي حتى لا يضيع أي قرش */
export function planDiscountShares(db: Pick<DB, 'invoices'>, plan: TreatmentPlan, ids: ID[]): Record<ID, number> {
  const open = plan.items.filter((i) => !isInvoiced(db, i))
  const picked = open.filter((i) => ids.includes(i.id))
  const used = sum(plan.items.filter((i) => isInvoiced(db, i)), (i) => i.planDiscountShare ?? 0)
  const left = Math.max(0, round2(Math.min(plan.discount, sum(plan.items, planItemNet)) - used))
  const base = sum(open, planItemNet)
  const out: Record<ID, number> = {}
  if (!base || !left) return out
  const target = picked.length === open.length ? left : round2((left * sum(picked, planItemNet)) / base)
  let acc = 0
  picked.forEach((i, n) => {
    const v = n === picked.length - 1 ? round2(target - acc) : round2((left * planItemNet(i)) / base)
    out[i.id] = v
    acc = round2(acc + v)
  })
  return out
}

const pick = (txs: readonly ShiftTransaction[], f: (t: ShiftTransaction) => boolean) => sum(txs.filter(f), (t) => t.amount)

/** ملخص مالي لأي مجموعة من حركات الدفتر */
export function ledger(txs: readonly ShiftTransaction[]) {
  const byMethod = (m: PaymentMethod) => pick(txs, (t) => t.category === 'invoice' && t.method === m)
  const collections = pick(txs, (t) => t.category === 'invoice')
  const refunds = pick(txs, (t) => t.category === 'refund')
  const expenses = pick(txs, (t) => t.category === 'expense')
  const otherIn = pick(txs, (t) => t.category === 'other_in')
  const otherOut = pick(txs, (t) => t.category === 'other_out')
  return {
    collections, refunds, expenses, otherIn, otherOut,
    netCollections: round2(collections - refunds),
    net: round2(collections - refunds - expenses),
    methods: { cash: byMethod('cash'), card: byMethod('card'), wallet: byMethod('wallet'), bank: byMethod('bank'), other: byMethod('other') },
    cashIn: pick(txs, (t) => t.method === 'cash' && t.direction === 'in'),
    cashOut: pick(txs, (t) => t.method === 'cash' && t.direction === 'out'),
    cashReceived: byMethod('cash'),
    cashExpenses: pick(txs, (t) => t.method === 'cash' && t.category === 'expense'),
    cashRefunds: pick(txs, (t) => t.method === 'cash' && t.category === 'refund'),
    cashOtherIn: pick(txs, (t) => t.method === 'cash' && t.category === 'other_in'),
    cashOtherOut: pick(txs, (t) => t.method === 'cash' && t.category === 'other_out'),
  }
}

export function shiftSummary(db: Pick<DB, 'transactions' | 'invoices' | 'payments'>, shift: Shift) {
  const txs = indexBy(db.transactions, 'shiftId').get(shift.id) ?? []
  const l = ledger(txs)
  const expected = round2(shift.openingCash + l.cashIn - l.cashOut)
  const sales = sum((indexBy(db.invoices, 'shiftId').get(shift.id) ?? []).filter((i) => !i.cancelled), (i) => invoiceAmounts(i).total)
  return { ...l, txs, expected, sales, difference: shift.countedCash === undefined ? undefined : round2(shift.countedCash - expected) }
}

export interface Range { from: Day; to: Day }
export const inRange = (d: Day, r: Range) => d >= r.from && d <= r.to
export const txInRange = (db: Pick<DB, 'transactions'>, r: Range) => db.transactions.filter((t) => inRange(dayOf(t.at), r))
export const invoicesInRange = (db: Pick<DB, 'invoices'>, r: Range) => db.invoices.filter((i) => !i.cancelled && inRange(i.date, r))

/** العمولة تُستحق على المحصَّل فعليًا من فواتير الطبيب، لا على المفوتر */
export function dentistFinance(db: DB, dentistId: ID, r?: Range) {
  const rate = byId(db.employees, dentistId)?.commissionRate ?? 0
  const own = (indexBy(db.invoices, 'dentistId').get(dentistId) ?? []).filter((i) => !i.cancelled)
  const pays = indexBy(db.payments, 'invoiceId')
  const billed = sum(own.filter((i) => !r || inRange(i.date, r)), (i) => invoiceAmounts(i).total)
  const collected = sum(own.flatMap((i) => pays.get(i.id) ?? []).filter((p) => !r || inRange(dayOf(p.at), r)), signed)
  const earned = round2((collected * rate) / 100)
  const paidOut = sum(db.expenses.filter((e: Expense) => e.category === COMMISSION_CATEGORY && e.dentistId === dentistId && (!r || inRange(e.date, r))), (e) => e.amount)
  return { rate, billed, collected, earned, paidOut, balance: round2(earned - paidOut) }
}

export const outstandingInvoices = (db: DB) =>
  db.invoices.filter((i) => !i.cancelled).map((inv) => ({ inv, t: invoiceTotals(db, inv) })).filter((x) => x.t.remaining > 0)

export const itemQty = (db: Pick<DB, 'movements'>, itemId: ID) => sum(indexBy(db.movements, 'itemId').get(itemId) ?? [], (m) => m.delta)
