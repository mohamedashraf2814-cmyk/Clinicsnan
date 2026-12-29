import { expect, test } from 'vitest'
import type { Invoice, Payment, Shift, ShiftTransaction, TreatmentPlan } from '../types'
import { invoiceAmounts, invoiceTotals, planDiscountShares, shiftSummary } from './finance'

const inv = (p: Partial<Invoice> = {}): Invoice => ({ id: 'i', number: 'INV', patientId: 'p', dentistId: 'd', items: [{ id: '1', name: 'أ', teeth: [], price: 1000, qty: 2, discount: 100 }], discount: 200, taxRate: 0, date: '2026-01-01', dueDate: '2026-01-01', createdAt: '', cancelled: false, notes: '', ...p })
const pay = (amount: number, kind: Payment['kind'] = 'payment'): Payment => ({ id: Math.random().toString(), number: '', invoiceId: 'i', patientId: 'p', kind, amount, method: 'cash', at: '', employeeId: 'e', note: '' })

test('invoice totals, partial payment, refund, tax, cancellation', () => {
  expect(invoiceAmounts(inv())).toMatchObject({ subtotal: 1900, discount: 200, tax: 0, total: 1700 })
  expect(invoiceAmounts(inv({ taxRate: 14 })).total).toBe(1938)
  expect(invoiceTotals({ payments: [] }, inv()).status).toBe('unpaid')
  expect(invoiceTotals({ payments: [pay(700)] }, inv())).toMatchObject({ paid: 700, remaining: 1000, status: 'partial' })
  expect(invoiceTotals({ payments: [pay(700), pay(1000)] }, inv())).toMatchObject({ remaining: 0, status: 'paid' })
  expect(invoiceTotals({ payments: [pay(1700), pay(300, 'refund')] }, inv())).toMatchObject({ paid: 1400, remaining: 300, status: 'partial' })
  expect(invoiceTotals({ payments: [] }, inv({ cancelled: true }))).toMatchObject({ remaining: 0, status: 'cancelled' })
})
test('expected cash = opening + cash in - cash out, card excluded', () => {
  const t = (p: Partial<ShiftTransaction>) => ({ id: Math.random().toString(), number: '', shiftId: 's', at: '', description: '', category: 'invoice', direction: 'in', amount: 0, method: 'cash', employeeId: '', ...p }) as ShiftTransaction
  const s = { id: 's', openingCash: 500, countedCash: 1230 } as Shift
  const r = shiftSummary({ invoices: [], payments: [], transactions: [t({ amount: 1000 }), t({ amount: 400, method: 'card' }), t({ amount: 200, category: 'expense', direction: 'out' }), t({ amount: 100, category: 'refund', direction: 'out' }), t({ amount: 50, category: 'other_in' })] }, s)
  expect(r).toMatchObject({ expected: 1250, difference: -20, collections: 1400, expenses: 200 })
})
test('plan discount is fully allocated across partial invoices', () => {
  const it = (id: string, price: number) => ({ id, serviceId: '', name: '', teeth: [], description: '', price, qty: 1, discount: 0, minutes: 0, done: false })
  const plan = { items: [it('a', 1000), it('b', 2000), it('c', 333)], discount: 500 } as unknown as TreatmentPlan
  const first = planDiscountShares({ invoices: [] }, plan, ['a'])
  plan.items[0].invoiceId = 'i'; plan.items[0].planDiscountShare = first.a
  const rest = planDiscountShares({ invoices: [inv()] }, plan, ['b', 'c'])
  expect(Math.round((first.a + rest.b + rest.c) * 100) / 100).toBe(500)
})
