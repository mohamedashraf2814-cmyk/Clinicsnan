import { expect, test } from 'vitest'
import { createSeed } from '../data/seed'
import { MSG, patientWa, waNumber } from './whatsapp'

test('egyptian and international numbers', () => {
  for (const n of ['01012345678', '+20 101 234 5678', '00201012345678', '1012345678', '٠١٠١٢٣٤٥٦٧٨']) expect(waNumber(n)).toBe('201012345678')
  expect(waNumber('966501234567')).toBe('966501234567')
  for (const n of ['', '0123', '01300001001', '0233334444', '2013']) expect(waNumber(n)).toBeNull()
})
test('demo patients can never be messaged, and no message leaks the diagnosis', () => {
  const db = createSeed()
  expect(db.patients.every((p) => patientWa(p) === null)).toBe(true)
  const v = db.visits.find((x) => x.diagnosis)!
  expect(MSG.care(db, v) + MSG.followUp(db, v)).not.toContain(v.diagnosis)
  const text = db.invoices.slice(0, 50).map((i) => MSG.invoice(db, i)).join() + MSG.payment(db, db.payments[0]) + MSG.appointment(db, db.appointments[0]) + MSG.due(db, db.patients[3].id)
  expect(text).not.toMatch(/undefined|false|NaN|null/)
  console.log(MSG.invoice(db, db.invoices[40]))
})
