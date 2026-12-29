import { expect, test } from 'vitest'
import { createSeed } from './seed'
import { invoiceTotals, itemQty, shiftSummary } from '../lib/finance'
import { today, dayOf } from '../lib/format'

test('seed is consistent', () => {
  const t0 = performance.now()
  const db = createSeed()
  console.log('ms', Math.round(performance.now() - t0), 'KB', Math.round(JSON.stringify(db).length / 1024), Object.fromEntries(Object.entries(db).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).length])))
  const T = today()
  console.log(db.appointments.filter((a) => a.date === T).reduce<Record<string, number>>((m, a) => ({ ...m, [a.status]: (m[a.status] ?? 0) + 1 }), {}))
  const totals = db.invoices.map((i) => invoiceTotals(db, i))
  console.log('billed', totals.reduce((a, t) => a + t.total, 0), 'remaining', totals.reduce((a, t) => a + t.remaining, 0), 'exp', db.expenses.reduce((a, t) => a + t.amount, 0))
  for (const t of totals) expect(t.remaining).toBeGreaterThanOrEqual(0)
  for (const i of db.inventory) expect(itemQty(db, i.id)).toBeGreaterThan(0)
  for (const s of db.shifts) { const r = shiftSummary(db, s); expect(r.expected, s.number).toBeGreaterThanOrEqual(0); if (s.status === 'closed') expect(Math.abs(r.difference!)).toBeLessThanOrEqual(50) }
  expect(db.shifts.filter((s) => s.status === 'open')).toHaveLength(1)
  for (const x of db.transactions) expect(dayOf(x.at) <= T).toBe(true)
  const ids = Object.values(db).filter(Array.isArray).flatMap((l) => (l as { id?: string }[]).map((x) => x.id).filter(Boolean))
  expect(new Set(ids).size).toBe(ids.length)
})
