import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Printer, Trash2 } from 'lucide-react'
import type { ID, InvoiceItem, PaymentMethod } from '../types'
import type { DialogProps } from './open'
import { openDialog } from './open'
import { DentistSelect, PatientPicker } from './people'
import { Alert, Button, Check2, Dl, Empty, Field, FormModal, IconButton, Input, Modal, NumberInput, Roll, Row, Segmented, Select, Textarea, cx } from '../components/ui'
import { WhatsApp } from '../components/WhatsApp'
import { MSG } from '../lib/whatsapp'
import { SuccessMark } from '../components/SuccessMark'
import { TeethPicker } from '../components/Odontogram'
import { useDB } from '../store/db'
import { printDoc, run, toast } from '../store/ui'
import { addMovement, addPayment, addStock, canRunShifts, closeShift, createExpense, expenseLocked, openShift, openShifts, saveInvoice, saveItem, updateExpense } from '../services/billing'
import { payLabCase } from '../services/clinical'
import { byId, invoiceAmounts, invoiceTotals, itemQty, lineNet, shiftSummary } from '../lib/finance'
import { addDays, money, num, round2, today, uid } from '../lib/format'
import { METHOD } from '../lib/status'
import { ReceiptDoc } from '../print/docs'

type D<K extends keyof DialogProps> = DialogProps[K] & { onClose: () => void }

export function MethodPicker({ value, onChange }: { value: PaymentMethod; onChange: (m: PaymentMethod) => void }) {
  const { methods } = useDB().settings
  return (
    <div role="group" aria-label="طريقة الدفع" className="flex flex-wrap gap-1.5">
      {methods.map((m) => <button type="button" key={m} aria-pressed={m === value} onClick={() => onChange(m)} className={cx('min-h-10 rounded-[9px] border px-3 text-[13.5px]', m === value ? 'border-navy bg-navy text-white' : 'border-[#cbd5e1] hover:bg-tint')}>{METHOD[m]}</button>)}
    </div>
  )
}
/** اختيار الوردية عند وجود أكثر من خزينة مفتوحة، أو تنبيه بفتح وردية */
function ShiftField({ method, value, onChange }: { method: PaymentMethod; value: ID; onChange: (id: ID) => void }) {
  const open = openShifts(useDB())
  if (!open.length) return method === 'cash' ? <Alert>لا توجد وردية مفتوحة، والحركة النقدية تحتاج وردية. <button type="button" className="font-bold underline" onClick={() => openDialog('openShift', {})}>افتح وردية الآن</button></Alert> : <Alert tone="blue">لا توجد وردية مفتوحة. ستُسجَّل الحركة في الحسابات بدون وردية.</Alert>
  if (open.length === 1) return <p className="text-[13.5px] text-soft">تُسجَّل على الوردية {open[0].number}، {open[0].register}</p>
  return <Field label="الوردية"><Select value={value || open[0].id} onChange={(e) => onChange(e.target.value)} options={open.map((s) => [s.id, `${s.number}\u200F، ${s.register}`] as const)} /></Field>
}

export function PaymentForm({ invoiceId, onClose, refund }: { invoiceId: ID; onClose: () => void; refund?: boolean }) {
  const db = useDB(), inv = byId(db.invoices, invoiceId)
  const t = inv && invoiceTotals(db, inv), max = t ? (refund ? t.paid : t.remaining) : 0
  const [amount, setAmount] = useState<number | ''>(max)
  const [method, setMethod] = useState<PaymentMethod>(db.settings.methods[0] ?? 'cash'), [note, setNote] = useState(''), [shiftId, setShift] = useState('')
  const [paid, setPaid] = useState<ID | null>(null)
  if (!inv || !t) return null
  const p = byId(db.patients, inv.patientId), pay = byId(db.payments, paid ?? undefined)
  if (pay) return (
    <Modal size="sm" title={refund ? 'تم تسجيل الاسترداد' : 'تم تسجيل الدفعة'} onClose={onClose} footer={<><Button variant="outline" onClick={onClose}>تم</Button><WhatsApp label="إرسال الإيصال" patientId={pay.patientId} kind="payment" refId={pay.id} text={() => MSG.payment(db, pay)} /><Button variant="outline" icon={Printer} onClick={() => { onClose(); printDoc(`إيصال ${pay.number}`, <ReceiptDoc pay={pay} />) }}>طباعة الإيصال</Button></>}>
      <SuccessMark />
      <p className="text-center text-[30px] font-bold"><Roll>{money(pay.amount)}</Roll></p>
      <Dl className="mt-3" rows={[['المريض', p?.name], ['رقم الإيصال', pay.number], ['طريقة الدفع', METHOD[pay.method]], ['المتبقي على الفاتورة', money(t.remaining)]]} />
    </Modal>
  )
  const err = amount !== '' && amount > max ? `الحد الأقصى ${money(max)}` : undefined
  return (
    <FormModal title={refund ? 'استرداد مبلغ' : 'تسجيل دفعة'} sub={`${inv.number}\u200F، ${p?.name}`} onClose={onClose} submit={refund ? 'تسجيل الاسترداد' : `تحصيل ${money(Number(amount) || 0)}`}
      onSubmit={() => { const r = run(() => addPayment({ invoiceId, amount: Number(amount), method, note, shiftId: shiftId || undefined, kind: refund ? 'refund' : 'payment' })); if (r) setPaid(r) }}>
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-line text-center">{([['الإجمالي', t.total], ['المدفوع', t.paid], ['المتبقي', t.remaining]] as const).map(([l, v]) => <div key={l} className="bg-white p-2.5"><p className="text-[12.5px] text-soft">{l}</p><p className="font-bold">{money(v)}</p></div>)}</div>
      <Field label={refund ? 'المبلغ المسترد' : 'المبلغ'} required error={err}><NumberInput autoFocus value={amount} onValue={setAmount} suffix="ج.م" invalid={!!err} className="text-[18px] font-semibold" /></Field>
      {!refund && t.remaining > 100 && <div className="flex gap-1.5">{([['كامل المتبقي', 1], ['النصف', 0.5], ['الربع', 0.25]] as const).map(([l, k]) => <Button key={l} size="sm" variant="outline" onClick={() => setAmount(round2(t.remaining * k))}>{l}</Button>)}</div>}
      <div><p className="mb-1.5 text-[13px] font-medium text-soft">طريقة {refund ? 'الاسترداد' : 'الدفع'}</p><MethodPicker value={method} onChange={setMethod} /></div>
      <ShiftField method={method} value={shiftId} onChange={setShift} />
      <Field label="ملاحظة"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </FormModal>
  )
}

export function InvoiceForm({ id, onClose, ...init }: D<'invoice'>) {
  const db = useDB(), nav = useNavigate(), old = byId(db.invoices, id)
  const [f, setF] = useState(() => ({ patientId: old?.patientId ?? init.patientId ?? '', dentistId: old?.dentistId ?? init.dentistId ?? '', date: old?.date ?? today(), dueDate: old?.dueDate ?? addDays(today(), 14), discount: old?.discount ?? 0, notes: old?.notes ?? '', items: old?.items ?? ([] as InvoiceItem[]) }))
  const [tried, setTried] = useState(false)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  const item = (iid: ID, p: Partial<InvoiceItem>) => set({ items: f.items.map((i) => (i.id === iid ? { ...i, ...p } : i)) })
  const taxRate = old?.taxRate ?? (db.settings.taxEnabled ? db.settings.taxRate : 0)
  const t = invoiceAmounts({ ...f, taxRate })
  const add = (sid: string) => { const s = byId(db.treatments, sid); if (s) set({ items: [...f.items, { id: uid('li'), serviceId: s.id, name: s.name, teeth: [], price: s.price, qty: 1, discount: 0 }] }) }
  const submit = () => {
    setTried(true)
    if (!f.patientId || !f.dentistId || !f.items.length) return
    if (f.items.some((i) => i.qty <= 0 || i.discount > i.price * i.qty)) return toast('راجع الكميات والخصومات في البنود', 'error')
    const r = run(() => saveInvoice({ ...f, ...(init.appointmentId ? { appointmentId: init.appointmentId } : {}) }, id), old ? 'تم تعديل الفاتورة' : 'تم إصدار الفاتورة')
    if (r) { onClose(); if (!id) nav(`/billing/${r}`) }
  }
  return (
    <FormModal size="xl" title={old ? `تعديل ${old.number}` : 'فاتورة جديدة'} onClose={onClose} onSubmit={submit} submit={old ? 'حفظ الفاتورة' : 'إصدار الفاتورة'} extra={<p className="text-[17px] font-bold">الإجمالي {money(t.total)}</p>}>
      <Row><Field label="المريض" required error={tried && !f.patientId ? 'مطلوب' : undefined}><PatientPicker value={f.patientId} onChange={(v) => set({ patientId: v })} disabled={!!old} /></Field><Field label="الطبيب" required error={tried && !f.dentistId ? 'مطلوب' : undefined}><DentistSelect value={f.dentistId} onChange={(v) => set({ dentistId: v })} /></Field></Row>
      <Row><Field label="تاريخ الفاتورة"><Input type="date" value={f.date} max={today()} disabled={!!old} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field><Field label="تاريخ الاستحقاق"><Input type="date" value={f.dueDate} min={f.date} onChange={(e) => e.target.value && set({ dueDate: e.target.value })} /></Field></Row>
      <div className="space-y-2">
        <Field label="أضف خدمة" error={tried && !f.items.length ? 'أضف بندًا واحدًا على الأقل' : undefined}><Select value="" placeholder="اختر من كتالوج الخدمات" onChange={(e) => add(e.target.value)} options={db.treatments.filter((s) => s.active).map((s) => [s.id, `${s.name}، ${money(s.price)}`] as const)} /></Field>
        {f.items.map((i) => (
          <div key={i.id} className="rounded-xl border p-3">
            <div className="flex items-center gap-2"><Input aria-label="اسم البند" value={i.name} onChange={(e) => item(i.id, { name: e.target.value })} className="font-medium" /><span className="tnum shrink-0 font-bold">{money(lineNet(i))}</span><IconButton icon={Trash2} label="حذف البند" tone="danger" onClick={() => set({ items: f.items.filter((x) => x.id !== i.id) })} /></div>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-[1fr_1fr_1fr_2fr]"><Field label="السعر"><NumberInput value={i.price} onValue={(v) => item(i.id, { price: v || 0 })} /></Field><Field label="الكمية"><NumberInput value={i.qty} step={1} onValue={(v) => item(i.id, { qty: Math.floor(v || 0) })} /></Field><Field label="الخصم"><NumberInput value={i.discount} onValue={(v) => item(i.id, { discount: v || 0 })} /></Field><div className="col-span-3 sm:col-span-1"><p className="mb-1 text-[13px] font-medium text-soft">الأسنان</p><TeethPicker value={i.teeth} onChange={(v) => item(i.id, { teeth: v })} /></div></div>
          </div>
        ))}
      </div>
      <Row><Field label="ملاحظات"><Textarea rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
        <div className="space-y-2"><Field label="خصم على الفاتورة"><NumberInput suffix="ج.م" value={f.discount} max={t.subtotal} onValue={(v) => set({ discount: Math.min(v || 0, t.subtotal) })} /></Field><Dl rows={[['المجموع', money(t.subtotal)], taxRate > 0 && [`ضريبة ${taxRate}%`, money(t.tax)], ['الإجمالي', <b className="text-[17px]">{money(t.total)}</b>]]} /></div></Row>
    </FormModal>
  )
}

export function OpenShiftForm({ onClose }: D<'openShift'>) {
  const db = useDB(), s = db.settings, taken = openShifts(db).map((x) => x.register), free = s.registers.filter((r) => !taken.includes(r))
  const staff = db.employees.filter((e) => e.active && ['receptionist', 'accountant', 'manager', 'admin'].includes(e.role))
  const [f, set] = useState({ register: free[0] ?? '', name: new Date().getHours() < 16 ? 'الصباحية' : 'المسائية', employeeId: staff.some((e) => e.id === db.currentUserId) ? db.currentUserId : staff[0]?.id ?? '', openingCash: 1000 as number | '', notes: '' })
  if (!canRunShifts()) return <Modal size="sm" title="فتح وردية" onClose={onClose}><Alert tone="blue">فتح الورديات متاح للاستقبال والحسابات والإدارة. بدّل المستخدم من قائمة الحساب.</Alert></Modal>
  if (!free.length) return <Modal size="sm" title="فتح وردية" onClose={onClose}><Alert>كل الخزائن عليها ورديات مفتوحة. أغلق الوردية الحالية قبل فتح وردية جديدة.</Alert></Modal>
  return (
    <FormModal title="فتح وردية" onClose={onClose} submit="فتح الوردية" onSubmit={() => run(() => { openShift({ ...f, openingCash: f.openingCash === '' ? NaN : f.openingCash }); onClose() }, 'تم فتح الوردية')}>
      <Row><Field label="الخزينة"><Select value={f.register} onChange={(e) => set({ ...f, register: e.target.value })} options={free.map((r) => [r, r] as const)} /></Field><Field label="الوردية"><Select value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} options={['الصباحية', 'المسائية', 'يوم كامل'].map((n) => [n, n] as const)} /></Field></Row>
      <Row><Field label="الموظف المسؤول"><Select value={f.employeeId} onChange={(e) => set({ ...f, employeeId: e.target.value })} options={staff.map((e) => [e.id, e.name] as const)} /></Field><Field label="النقدية الافتتاحية" required><NumberInput suffix="ج.م" value={f.openingCash} onValue={(v) => set({ ...f, openingCash: v })} /></Field></Row>
      {!!taken.length && <Alert tone="blue">{taken.join('، ')}: عليها وردية مفتوحة حاليًا.</Alert>}
      <Field label="ملاحظات"><Textarea rows={2} value={f.notes} onChange={(e) => set({ ...f, notes: e.target.value })} /></Field>
    </FormModal>
  )
}
export function MovementForm({ shiftId, direction, onClose }: D<'movement'>) {
  const [f, set] = useState({ amount: '' as number | '', method: 'cash' as PaymentMethod, description: '' }), inn = direction === 'in'
  return (
    <FormModal size="sm" title={inn ? 'وارد آخر' : 'منصرف آخر'} sub={inn ? 'مثل تغذية الدرج بفكة' : 'مثل توريد نقدية للخزنة الرئيسية'} onClose={onClose} submit="تسجيل الحركة" onSubmit={() => run(() => { addMovement({ shiftId, direction, ...f, amount: Number(f.amount) }); onClose() }, 'تم تسجيل الحركة')}>
      <Field label="المبلغ" required><NumberInput autoFocus suffix="ج.م" value={f.amount} onValue={(v) => set({ ...f, amount: v })} /></Field><Field label="البيان" required><Input value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} /></Field><MethodPicker value={f.method} onChange={(m) => set({ ...f, method: m })} />
    </FormModal>
  )
}
export function CloseShiftForm({ id, onClose }: D<'closeShift'>) {
  const db = useDB(), shift = byId(db.shifts, id)
  const [counted, setCounted] = useState<number | ''>(''), [notes, setNotes] = useState(''), [by, setBy] = useState(db.currentUserId)
  if (!shift) return null
  const s = shiftSummary(db, shift), diff = counted === '' ? null : round2(counted - s.expected)
  return (
    <FormModal size="lg" title={`إغلاق الوردية ${shift.number}`} sub={`${shift.register}، ${shift.name}`} onClose={onClose} submit="إغلاق الوردية"
      onSubmit={() => { if (counted === '') return toast('اكتب النقدية الفعلية بعد العد', 'error'); run(() => { closeShift(id, { countedCash: counted, closedBy: by, closingNotes: notes }); onClose() }, 'تم إغلاق الوردية') }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <CashMath openingCash={shift.openingCash} s={s} />
        <div><h3 className="mb-1 font-semibold">باقي الإجماليات</h3><Dl rows={[['إجمالي المبيعات', money(s.sales)], ['إجمالي التحصيل', money(s.collections)], ['بطاقات', money(s.methods.card)], ['محافظ إلكترونية', money(s.methods.wallet)], ['تحويلات بنكية', money(s.methods.bank)], ['إجمالي المصروفات', money(s.expenses)]]} /></div>
      </div>
      <Row><Field label="النقدية الفعلية بعد العد" required><NumberInput autoFocus suffix="ج.م" value={counted} onValue={setCounted} className="text-[18px] font-semibold" /></Field><Field label="مسؤول الإغلاق"><Select value={by} onChange={(e) => setBy(e.target.value)} options={db.employees.filter((e) => e.active && e.role !== 'dentist').map((e) => [e.id, e.name] as const)} /></Field></Row>
      {diff !== null && (diff === 0 ? <Alert tone="green"><b>لا يوجد فرق.</b> النقدية الفعلية تطابق المتوقع.</Alert> : <Alert tone="red"><b>{diff < 0 ? 'عجز' : 'زيادة'} {money(Math.abs(diff))}.</b> راجع العد، ثم اكتب السبب في الملاحظات.</Alert>)}
      <Field label="ملاحظات الإغلاق" required={!!diff}><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <p className="text-[13px] text-soft">بعد الإغلاق لا يمكن تعديل حركات الوردية.</p>
    </FormModal>
  )
}
export function CashMath({ openingCash, s }: { openingCash: number; s: ReturnType<typeof shiftSummary> }) {
  const L = ([k, v, sign]: [string, number, '+' | '−' | '']) => <div key={k} className="flex justify-between gap-3 py-1.5"><span className="text-soft">{k}</span><span className="tnum font-medium"><span className="text-faint">{sign}</span> {money(v)}</span></div>
  return <div><h3 className="mb-1 font-semibold">درج النقدية</h3>{([['الرصيد الافتتاحي', openingCash, ''], ['نقدي محصّل', s.cashReceived, '+'], ['وارد نقدي آخر', s.cashOtherIn, '+'], ['مصروفات نقدية', s.cashExpenses, '−'], ['استردادات نقدية', s.cashRefunds, '−'], ['منصرف نقدي آخر', s.cashOtherOut, '−']] as [string, number, '+' | '−' | ''][]).map(L)}<div className="mt-1 flex justify-between border-t-2 border-navy pt-2 text-[16px] font-bold"><span>النقدية المتوقعة</span><span className="tnum">{money(s.expected)}</span></div></div>
}

export function ExpenseForm({ id, onClose, ...init }: D<'expense'>) {
  const db = useDB(), old = byId(db.expenses, id), cats = db.settings.expenseCategories
  const [f, setF] = useState(() => ({ category: old?.category ?? init.category ?? cats[0] ?? 'أخرى', description: old?.description ?? init.description ?? '', amount: (old?.amount ?? init.amount ?? '') as number | '', date: old?.date ?? today(), method: old?.method ?? ('cash' as PaymentMethod), notes: old?.notes ?? '' }))
  const [shiftId, setShift] = useState('')
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }))
  if (old && expenseLocked(old)) return <Modal size="sm" title={old.number} onClose={onClose}><Alert>المصروف داخل وردية مغلقة، لذلك لا يمكن تعديله أو حذفه. سجّل حركة تصحيح في وردية جديدة.</Alert></Modal>
  return (
    <FormModal title={old ? `تعديل ${old.number}` : 'تسجيل مصروف'} onClose={onClose} submit={old ? 'حفظ التعديل' : 'تسجيل المصروف'} onSubmit={() => run(() => { const e = { ...f, amount: Number(f.amount) }; if (id) updateExpense(id, e); else createExpense({ ...e, dentistId: init.dentistId, shiftId: shiftId || undefined }); onClose() }, 'تم حفظ المصروف')}>
      <Row><Field label="البند"><Select value={f.category} disabled={!!init.dentistId} onChange={(e) => set({ category: e.target.value })} options={[...new Set([...cats, f.category])].map((c) => [c, c] as const)} /></Field><Field label="المبلغ" required><NumberInput suffix="ج.م" value={f.amount} onValue={(v) => set({ amount: v })} /></Field></Row>
      <Field label="البيان"><Input value={f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      <Field label="التاريخ"><Input type="date" max={today()} value={f.date} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field>
      <MethodPicker value={f.method} onChange={(m) => set({ method: m })} />
      {f.date === today() ? !old && <ShiftField method={f.method} value={shiftId} onChange={setShift} /> : f.method === 'cash' && <Alert>المصروف النقدي يُسجَّل بتاريخ اليوم فقط لأنه يخصم من درج الوردية. اختر طريقة أخرى أو تاريخ اليوم.</Alert>}
      <Field label="ملاحظات"><Textarea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
    </FormModal>
  )
}

export function ItemForm({ id, onClose }: D<'item'>) {
  const db = useDB(), old = byId(db.inventory, id)
  const [f, setF] = useState(() => old ?? { code: '', name: '', category: '', unit: 'علبة', minQty: 5, price: 0, supplier: '', expiry: '', location: '' }), [qty, setQty] = useState<number | ''>(0), [tried, setTried] = useState(false)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p })), cats = [...new Set(db.inventory.map((i) => i.category))]
  return (
    <FormModal size="lg" title={old ? 'تعديل الصنف' : 'إضافة صنف'} onClose={onClose} submit="حفظ الصنف" onSubmit={() => { setTried(true); if (!f.name.trim() || !f.code.trim() || !f.category.trim()) return; run(() => { const { id: _, ...rest } = { id: '', ...f }; saveItem(rest, id, Number(qty) || 0); onClose() }, 'تم حفظ الصنف') }}>
      <Row cols={3}><Field label="اسم الصنف" required error={tried && !f.name.trim() ? 'مطلوب' : undefined}><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field><Field label="الكود" required error={tried && !f.code.trim() ? 'مطلوب' : undefined}><Input dir="ltr" className="text-end" value={f.code} onChange={(e) => set({ code: e.target.value })} /></Field><Field label="التصنيف" required error={tried && !f.category.trim() ? 'مطلوب' : undefined}><Input list="inv-cats" value={f.category} onChange={(e) => set({ category: e.target.value })} /><datalist id="inv-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></Field></Row>
      <Row cols={3}>{!old && <Field label="الرصيد الافتتاحي"><NumberInput value={qty} onValue={setQty} /></Field>}<Field label="الوحدة"><Input value={f.unit} onChange={(e) => set({ unit: e.target.value })} /></Field><Field label="الحد الأدنى"><NumberInput value={f.minQty} onValue={(v) => set({ minQty: v || 0 })} /></Field><Field label="سعر الشراء"><NumberInput suffix="ج.م" value={f.price} onValue={(v) => set({ price: v || 0 })} /></Field></Row>
      <Row cols={3}><Field label="المورد"><Input value={f.supplier} onChange={(e) => set({ supplier: e.target.value })} /></Field><Field label="تاريخ الصلاحية"><Input type="date" value={f.expiry} onChange={(e) => set({ expiry: e.target.value })} /></Field><Field label="مكان التخزين"><Input value={f.location} onChange={(e) => set({ location: e.target.value })} /></Field></Row>
    </FormModal>
  )
}
export function StockForm({ itemId, type: t0, patientId, dentistId, onClose }: D<'stock'>) {
  const db = useDB(), [type, setType] = useState(t0), [iid, setIid] = useState(itemId ?? ''), item = byId(db.inventory, iid), have = item ? itemQty(db, iid) : 0
  const [qty, setQty] = useState<number | ''>(''), [cost, setCost] = useState<number | ''>(item?.price ?? ''), [note, setNote] = useState(''), [pid, setPid] = useState(patientId ?? ''), [asExp, setAsExp] = useState(true), [method, setMethod] = useState<PaymentMethod>('bank')
  const n = Number(qty) || 0, delta = type === 'purchase' ? n : type === 'usage' ? -n : qty === '' ? 0 : round2(n - have)
  const bad = !!item && have + delta < 0
  return (
    <FormModal title="حركة مخزون" onClose={onClose} submit="تسجيل الحركة" onSubmit={() => run(() => { addStock({ itemId: iid, type, delta, note, ...(pid ? { patientId: pid } : {}), ...(dentistId ? { dentistId } : {}), ...(type === 'purchase' && cost !== '' ? { unitCost: cost } : {}) }, type === 'purchase' && asExp ? { method } : undefined); onClose() }, 'تم تحديث الرصيد')}>
      <Segmented label="نوع الحركة" value={type} onChange={(v) => { setType(v); setQty('') }} options={[['purchase', 'شراء'], ['usage', 'صرف'], ['adjust', 'تسوية جرد']]} />
      <Field label="الصنف" required><Select value={iid} placeholder="اختر الصنف" onChange={(e) => { setIid(e.target.value); setCost(byId(db.inventory, e.target.value)?.price ?? '') }} options={db.inventory.map((i) => [i.id, `${i.name} (المتاح ${num(itemQty(db, i.id))} ${i.unit})`] as const)} /></Field>
      <Row><Field label={type === 'adjust' ? 'الرصيد الفعلي بعد الجرد' : 'الكمية'} required error={bad ? `المتاح ${num(have)} ${item?.unit} فقط` : undefined}><NumberInput value={qty} onValue={setQty} suffix={item?.unit} invalid={bad} /></Field>{type === 'purchase' && <Field label="سعر الوحدة"><NumberInput suffix="ج.م" value={cost} onValue={setCost} /></Field>}</Row>
      {item && qty !== '' && !bad && <p className="rounded-lg bg-canvas px-3 py-2">الرصيد يتغير من <b>{num(have)}</b> إلى <b>{num(have + delta)}</b> {item.unit}{type === 'purchase' && cost ? <>، بتكلفة <b>{money(n * cost)}</b></> : null}</p>}
      {type === 'purchase' && <><Check2 checked={asExp} onChange={setAsExp} label="تسجيل التكلفة كمصروف مستلزمات طبية" />{asExp && <MethodPicker value={method} onChange={setMethod} />}</>}
      {type === 'usage' && <Field label="المريض (اختياري)"><PatientPicker value={pid} onChange={setPid} /></Field>}
      <Field label="ملاحظات"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </FormModal>
  )
}
export function LabPayForm({ id, onClose }: D<'labPay'>) {
  const db = useDB(), c = byId(db.labCases, id), [m, setM] = useState<PaymentMethod>('bank'), [sh, setSh] = useState('')
  if (!c) return <Empty title="الحالة غير موجودة" />
  return <FormModal size="sm" title="سداد تكلفة المعمل" sub={`${c.lab}، ${c.number}`} onClose={onClose} submit={`سداد ${money(c.cost)}`} onSubmit={() => run(() => { payLabCase(id, m, sh || undefined); onClose() }, 'تم السداد وتسجيله كمصروف')}><MethodPicker value={m} onChange={setM} /><ShiftField method={m} value={sh} onChange={setSh} /></FormModal>
}
