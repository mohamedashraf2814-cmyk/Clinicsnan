import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lock, Plus, Trash2 } from 'lucide-react'
import type { LabStatus, PlanItem, PlanStatus, Prescription, Priority, ToothCondition, Treatment } from '../types'
import type { DialogProps } from './open'
import { DentistSelect, PatientPicker } from './people'
import { Alert, Avatar, Button, Check2, Field, FormModal, IconButton, Input, Modal, NumberInput, Row, Select, Textarea, cx } from '../components/ui'
import { TeethPicker } from '../components/Odontogram'
import { currentUser, useDB } from '../store/db'
import { run, toast } from '../store/ui'
import { planItem, saveLabCase, savePlan, savePrescription, saveTreatment, type LabInput } from '../services/clinical'
import { switchUser } from '../services/system'
import { byId, isInvoiced, planItemNet, sum } from '../lib/finance'
import { addDays, money, today } from '../lib/format'
import { CONDITION, CONDITIONS } from '../lib/dental'
import { homeOf } from '../nav'
import { LAB, PLAN, PRIORITY, ROLE } from '../lib/status'

type D<K extends keyof DialogProps> = DialogProps[K] & { onClose: () => void }
const opts = <K extends string>(m: Record<K, { label: string }>) => (Object.keys(m) as K[]).map((k) => [k, m[k].label] as const)

export function PlanForm({ id, onSaved, onClose, ...init }: D<'plan'>) {
  const db = useDB(), nav = useNavigate(), old = byId(db.plans, id)
  const [f, setF] = useState(() => (old ? { ...old } : { patientId: init.patientId ?? '', dentistId: init.dentistId ?? (currentUser().role === 'dentist' ? currentUser().id : ''), title: '', priority: 'normal' as Priority, status: 'proposed' as PlanStatus, items: [] as PlanItem[], discount: 0, notes: '' }))
  const [tried, setTried] = useState(false)
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p })), item = (iid: string, p: Partial<PlanItem>) => set({ items: f.items.map((i) => (i.id === iid ? { ...i, ...p } : i)) })
  const gross = sum(f.items, planItemNet), net = Math.max(0, gross - f.discount), anyInv = f.items.some((i) => isInvoiced(db, i))
  // الأسنان التي سجّل الطبيب عليها حالة تحتاج إجراء
  const flagged = (db.teeth.filter((t) => t.patientId === f.patientId && t.conditions.some((c) => c === 'caries' || c === 'follow_up'))).map((t) => t.tooth).filter((t) => !f.items.some((i) => i.teeth.includes(t)))
  const submit = () => {
    setTried(true)
    if (!f.patientId || !f.dentistId || !f.title.trim() || !f.items.length) return
    if (f.items.some((i) => i.qty < 1 || i.discount > i.price * i.qty)) return toast('راجع الكميات والخصومات', 'error')
    const { id: _a, number: _b, createdAt: _c, ...body } = { id: '', number: '', createdAt: '', ...f }
    const r = run(() => savePlan(body, id), 'تم حفظ خطة العلاج')
    if (r) { onClose(); if (onSaved) onSaved(r); else if (!id) nav(`/plans/${r}`) }
  }
  return (
    <FormModal size="xl" title={old ? `تعديل ${old.number}` : 'خطة علاج جديدة'} onClose={onClose} onSubmit={submit} submit="حفظ الخطة" extra={<p className="text-[17px] font-bold">الصافي {money(net)}</p>}>
      <Row><Field label="المريض" required error={tried && !f.patientId ? 'مطلوب' : undefined}><PatientPicker value={f.patientId} onChange={(v) => set({ patientId: v })} disabled={!!old || !!init.patientId} /></Field><Field label="الطبيب المسؤول" required error={tried && !f.dentistId ? 'مطلوب' : undefined}><DentistSelect value={f.dentistId} onChange={(v) => set({ dentistId: v })} /></Field></Row>
      <Row cols={3}><Field label="عنوان الخطة" required error={tried && !f.title.trim() ? 'مطلوب' : undefined}><Input value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="مثال: علاج عصب وتركيبة" /></Field><Field label="الأولوية"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })} options={opts(PRIORITY)} /></Field><Field label="الحالة"><Select value={f.status} onChange={(e) => set({ status: e.target.value as PlanStatus })} options={opts(PLAN)} /></Field></Row>
      {!!flagged.length && <Alert tone="blue">أسنان عليها تسوس أو متابعة وغير مدرجة في الخطة: <bdi dir="ltr" className="tnum font-bold">{flagged.join(' ، ')}</bdi></Alert>}
      <Field label="أضف إجراءً" error={tried && !f.items.length ? 'أضف إجراءً واحدًا على الأقل' : undefined}><Select value="" placeholder="اختر من كتالوج الخدمات" onChange={(e) => { const s = byId(db.treatments, e.target.value); if (s) set({ items: [...f.items, planItem(s)] }) }} options={db.treatments.filter((s) => s.active).map((s) => [s.id, `${s.name}، ${money(s.price)}`] as const)} /></Field>
      {f.items.map((i) => {
        const locked = isInvoiced(db, i) || i.done
        return (
          <div key={i.id} className={cx('rounded-xl border p-3', locked && 'bg-tint')}>
            <div className="mb-2 flex items-center justify-between gap-2"><b>{i.name}</b><span className="flex items-center gap-1"><span className="tnum font-semibold">{money(planItemNet(i))}</span>{locked ? <span className="flex items-center gap-1 text-[12.5px] text-soft"><Lock size={13} />{i.done ? 'تم تنفيذه' : 'مفوتر'}</span> : <IconButton icon={Trash2} label="حذف الإجراء" tone="danger" onClick={() => set({ items: f.items.filter((x) => x.id !== i.id) })} />}</span></div>
            <fieldset disabled={locked} className="space-y-2"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Field label="السعر"><NumberInput value={i.price} onValue={(v) => item(i.id, { price: v || 0 })} /></Field><Field label="الكمية"><NumberInput step={1} value={i.qty} onValue={(v) => item(i.id, { qty: Math.floor(v || 0) })} /></Field><Field label="الخصم"><NumberInput value={i.discount} onValue={(v) => item(i.id, { discount: v || 0 })} /></Field><Field label="المدة"><NumberInput suffix="دقيقة" value={i.minutes} onValue={(v) => item(i.id, { minutes: v || 0 })} /></Field></div>
              <Row><div><p className="mb-1 text-[13px] font-medium text-soft">الأسنان</p><TeethPicker value={i.teeth} onChange={(v) => item(i.id, { teeth: v, qty: i.qty === Math.max(1, i.teeth.length) ? Math.max(1, v.length) : i.qty })} /></div><Field label="وصف الإجراء"><Input value={i.description} onChange={(e) => item(i.id, { description: e.target.value })} /></Field></Row></fieldset>
          </div>
        )
      })}
      <Row><Field label="ملاحظات"><Textarea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field><Field label="خصم على الخطة" hint={anyInv ? 'لا يتغير بعد إصدار أول فاتورة' : undefined}><NumberInput suffix="ج.م" disabled={anyInv} value={f.discount} onValue={(v) => set({ discount: Math.min(v || 0, gross) })} /></Field></Row>
    </FormModal>
  )
}

export function RxForm({ patientId, dentistId, visitId, onClose }: D<'rx'>) {
  const db = useDB(), p = byId(db.patients, patientId), blank = { drug: '', dose: '', frequency: '', duration: '' }
  const [f, set] = useState<Omit<Prescription, 'id' | 'number'>>({ patientId, dentistId: dentistId ?? (currentUser().role === 'dentist' ? currentUser().id : ''), date: today(), items: [{ ...blank }], notes: '', ...(visitId ? { visitId } : {}) })
  const upd = (n: number, k: keyof typeof blank, v: string) => set({ ...f, items: f.items.map((x, i) => (i === n ? { ...x, [k]: v } : x)) })
  return (
    <FormModal size="lg" title="روشتة جديدة" sub={p?.name} onClose={onClose} submit="حفظ الروشتة" onSubmit={() => { const items = f.items.filter((i) => i.drug.trim()); if (!f.dentistId) return toast('اختر الطبيب', 'error'); if (!items.length) return toast('اكتب دواءً واحدًا على الأقل', 'error'); run(() => { savePrescription({ ...f, items }); onClose() }, 'تم حفظ الروشتة') }}>
      {!!p?.allergies.length && <Alert tone="red"><b>المريض لديه حساسية من: {p.allergies.join('، ')}</b></Alert>}{p?.medications && <Alert>الأدوية الحالية: {p.medications}</Alert>}
      <Row><Field label="الطبيب"><DentistSelect value={f.dentistId} onChange={(v) => set({ ...f, dentistId: v })} /></Field><Field label="التاريخ"><Input type="date" value={f.date} onChange={(e) => e.target.value && set({ ...f, date: e.target.value })} /></Field></Row>
      {f.items.map((i, n) => <div key={n} className="grid grid-cols-2 items-end gap-2 rounded-xl border p-3 sm:grid-cols-[2fr_1fr_1.2fr_1fr_auto]"><Field label="الدواء" className="col-span-2 sm:col-span-1"><Input value={i.drug} onChange={(e) => upd(n, 'drug', e.target.value)} /></Field><Field label="الجرعة"><Input value={i.dose} onChange={(e) => upd(n, 'dose', e.target.value)} /></Field><Field label="التكرار"><Input value={i.frequency} onChange={(e) => upd(n, 'frequency', e.target.value)} /></Field><Field label="المدة"><Input value={i.duration} onChange={(e) => upd(n, 'duration', e.target.value)} /></Field><IconButton icon={Trash2} label="حذف الدواء" tone="danger" disabled={f.items.length === 1} onClick={() => set({ ...f, items: f.items.filter((_, x) => x !== n) })} /></div>)}
      <Button variant="outline" size="sm" icon={Plus} onClick={() => set({ ...f, items: [...f.items, { ...blank }] })}>دواء آخر</Button>
      <Field label="تعليمات"><Textarea rows={2} value={f.notes} onChange={(e) => set({ ...f, notes: e.target.value })} /></Field>
      <p className="text-[13px] text-soft">يكتب الطبيب الأدوية والجرعات بنفسه؛ النظام لا يقترح ولا يراجع التداخلات الدوائية.</p>
    </FormModal>
  )
}

export function ServiceForm({ id, onClose }: D<'service'>) {
  const db = useDB(), old = byId(db.treatments, id), [f, set] = useState<Omit<Treatment, 'id'>>(() => old ?? { name: '', category: db.settings.serviceCategories[0] ?? '', description: '', price: 0, minutes: 30, active: true }), [tried, setT] = useState(false)
  return (
    <FormModal title={old ? 'تعديل الخدمة' : 'إضافة خدمة'} onClose={onClose} submit="حفظ الخدمة" extra={<Check2 checked={f.active} onChange={(v) => set({ ...f, active: v })} label="خدمة نشطة" />} onSubmit={() => { setT(true); if (!f.name.trim()) return; run(() => { const { id: _, toothResult, ...rest } = { id: '', ...f }; saveTreatment({ ...rest, ...(toothResult ? { toothResult } : {}) }, id); onClose() }, 'تم حفظ الخدمة') }}>
      <Row><Field label="اسم الخدمة" required error={tried && !f.name.trim() ? 'مطلوب' : undefined}><Input value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /></Field><Field label="التصنيف"><Select value={f.category} onChange={(e) => set({ ...f, category: e.target.value })} options={[...new Set([...db.settings.serviceCategories, f.category])].map((c) => [c, c] as const)} /></Field></Row>
      <Field label="الوصف"><Textarea rows={2} value={f.description} onChange={(e) => set({ ...f, description: e.target.value })} /></Field>
      <Row><Field label="السعر الافتراضي"><NumberInput suffix="ج.م" value={f.price} onValue={(v) => set({ ...f, price: v || 0 })} /></Field><Field label="المدة المتوقعة"><NumberInput suffix="دقيقة" value={f.minutes} onValue={(v) => set({ ...f, minutes: v || 0 })} /></Field></Row>
      <Field label="تحديث مخطط الأسنان بعد التنفيذ" hint="تُسجَّل هذه الحالة على الأسنان المختارة عند تعليم الإجراء كمنفّذ في خطة العلاج"><Select value={f.toothResult ?? ''} placeholder="بدون تحديث" onChange={(e) => set({ ...f, toothResult: (e.target.value || undefined) as ToothCondition | undefined })} options={CONDITIONS.filter((c) => c !== 'sound').map((c) => [c, CONDITION[c].label] as const)} /></Field>
    </FormModal>
  )
}

export function LabForm({ id, onClose, ...init }: D<'lab'>) {
  const db = useDB(), old = byId(db.labCases, id)
  const [f, setF] = useState<LabInput>(() => old ?? { patientId: init.patientId ?? '', dentistId: init.dentistId ?? '', lab: '', caseType: 'تلبيسة زيركون', teeth: [], sentAt: today(), expectedAt: addDays(today(), 7), deliveredAt: '', cost: 0, notes: '', status: 'new' }), [tried, setT] = useState(false)
  const set = (p: Partial<LabInput>) => setF((x) => ({ ...x, ...p })), paid = !!old?.expenseId, labs = [...new Set(db.labCases.map((c) => c.lab))]
  const bad = !!f.sentAt && !!f.expectedAt && f.expectedAt < f.sentAt
  return (
    <FormModal size="lg" title={old ? `تعديل ${old.number}` : 'حالة معمل جديدة'} onClose={onClose} submit="حفظ الحالة" onSubmit={() => { setT(true); if (!f.patientId || !f.dentistId || !f.lab.trim() || bad) return; run(() => { const { id: _a, number: _b, expenseId: _c, ...rest } = { id: '', number: '', expenseId: undefined, ...f }; saveLabCase(rest, id); onClose() }, 'تم حفظ حالة المعمل') }}>
      <Row><Field label="المريض" required error={tried && !f.patientId ? 'مطلوب' : undefined}><PatientPicker value={f.patientId} onChange={(v) => set({ patientId: v })} disabled={!!old} /></Field><Field label="الطبيب" required error={tried && !f.dentistId ? 'مطلوب' : undefined}><DentistSelect value={f.dentistId} onChange={(v) => set({ dentistId: v })} /></Field></Row>
      <Row cols={3}><Field label="المعمل" required error={tried && !f.lab.trim() ? 'مطلوب' : undefined}><Input list="labs" value={f.lab} onChange={(e) => set({ lab: e.target.value })} /><datalist id="labs">{labs.map((l) => <option key={l} value={l} />)}</datalist></Field><Field label="نوع الحالة"><Input value={f.caseType} onChange={(e) => set({ caseType: e.target.value })} /></Field><Field label="الحالة"><Select value={f.status} onChange={(e) => set({ status: e.target.value as LabStatus })} options={opts(LAB)} /></Field></Row>
      <div><p className="mb-1 text-[13px] font-medium text-soft">رقم السن</p><TeethPicker value={f.teeth} onChange={(v) => set({ teeth: v })} /></div>
      <Row cols={3}><Field label="تاريخ الإرسال"><Input type="date" value={f.sentAt} onChange={(e) => set({ sentAt: e.target.value })} /></Field><Field label="التسليم المتوقع" error={bad ? 'بعد تاريخ الإرسال' : undefined}><Input type="date" value={f.expectedAt} onChange={(e) => set({ expectedAt: e.target.value })} /></Field><Field label="التسليم الفعلي"><Input type="date" value={f.deliveredAt} onChange={(e) => set({ deliveredAt: e.target.value })} /></Field></Row>
      <Row><Field label="التكلفة" hint={paid ? 'مسددة، لا يمكن تعديل المبلغ' : undefined}><NumberInput suffix="ج.م" disabled={paid} value={f.cost} onValue={(v) => set({ cost: v || 0 })} /></Field><Field label="ملاحظات للمعمل"><Input value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field></Row>
    </FormModal>
  )
}

export function UserSwitch({ onClose }: D<'user'>) {
  const db = useDB(), nav = useNavigate()
  return (
    <Modal title="تبديل المستخدم" sub="محاكاة لعرض واجهة كل دور" onClose={onClose}>
      <Alert tone="blue" className="mb-3">الأدوار هنا للعرض فقط، بدون كلمات مرور أو صلاحيات محمية على خادم.</Alert>
      <ul className="space-y-1">{db.employees.filter((e) => e.active).sort((a, b) => (a.role === 'dentist' ? 1 : 0) - (b.role === 'dentist' ? 1 : 0)).map((e) => <li key={e.id}><button type="button" onClick={() => { switchUser(e.id); onClose(); nav(homeOf(e.role)); toast(`تعمل الآن باسم ${e.name}`, 'info') }} className={cx('flex w-full items-center gap-3 rounded-xl p-2 text-start hover:bg-canvas', e.id === db.currentUserId && 'bg-brand-tint')}><Avatar name={e.name} /><span><b className="block">{e.name}</b><span className="text-[13px] text-soft">{ROLE[e.role]}{e.specialty && `، ${e.specialty}`}</span></span></button></li>)}</ul>
    </Modal>
  )
}
