import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarClock, FolderOpen, Pencil, Play, Printer, Receipt, UserPlus } from 'lucide-react'
import type { AppointmentStatus, Employee, ID, Patient, Role } from '../types'
import type { DialogProps } from './open'
import { openDialog } from './open'
import { Alert, Button, Check2, Combo, Dl, Field, FormModal, Input, Modal, NumberInput, Row, Select, Segmented, TagInput, Textarea, cx } from '../components/ui'
import { WhatsApp } from '../components/WhatsApp'
import { MSG } from '../lib/whatsapp'
import { useDB } from '../store/db'
import { confirmDialog, run } from '../store/ui'
import { createPatient, emptyPatient, samePhone, updatePatient, type PatientInput } from '../services/patients'
import { deleteAppointment, patchAppointment, saveAppointment, setAppointmentStatus, startSession } from '../services/appointments'
import { byId } from '../lib/finance'
import { checkSlot, freeSlots } from '../lib/scheduling'
import { addDays, digits, fmtAge, fmtDate, fmtTime, fmtWeekday, fromMin, timeOf, toMin, today } from '../lib/format'
import { APPT, ROLE, WEEKDAYS } from '../lib/status'
import { saveEmployee } from '../services/system'
import { saveInvoice } from '../services/billing'

type D<K extends keyof DialogProps> = DialogProps[K] & { onClose: () => void }

export function PatientPicker({ value, onChange, invalid, disabled }: { value: ID; onChange: (id: ID) => void; invalid?: boolean; disabled?: boolean }) {
  const db = useDB()
  return (
    <Combo<Patient> items={db.patients} value={value} onChange={onChange} invalid={invalid} disabled={disabled} label={(p) => p.name} text={(p) => `${p.name} ${p.phone} ${p.phone2} ${p.number}`} sub={(p) => `${p.number}\u200F، ${p.phone}`} placeholder="ابحث بالاسم أو الهاتف أو رقم الملف"
      footer={(q) => <button type="button" onClick={() => openDialog('patient', { phone: digits(q).length > 5 ? digits(q) : undefined, onSaved: onChange })} className="mt-1 flex w-full items-center gap-2 rounded-lg border-t px-3 py-2.5 font-medium text-brand hover:bg-canvas"><UserPlus size={16} />تسجيل مريض جديد</button>} />
  )
}
export const useDentists = (include?: ID) => useDB().employees.filter((e) => e.role === 'dentist' && (e.active || e.id === include))
export const DentistSelect = ({ value, onChange, invalid, all }: { value: ID; onChange: (v: ID) => void; invalid?: boolean; all?: string }) => <Select aria-label="الطبيب" value={value} invalid={invalid} onChange={(e) => onChange(e.target.value)} placeholder={all ?? 'اختر الطبيب'} options={useDentists(value).map((d) => [d.id, d.name] as const)} />

export function PatientForm({ id, phone, onSaved, onClose }: D<'patient'>) {
  const db = useDB(), nav = useNavigate()
  const old = byId(db.patients, id)
  const [f, setF] = useState<PatientInput>(() => (old ? { ...old } : { ...emptyPatient(), phone: phone ?? '' }))
  const [err, setErr] = useState<Record<string, string>>({})
  const set = <K extends keyof PatientInput>(k: K, v: PatientInput[K]) => { setF((x) => ({ ...x, [k]: v })); setErr((e) => ({ ...e, [k]: '' })) }
  const dup = [...samePhone(db, f.phone, id), ...samePhone(db, f.phone2, id)].filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i)
  const submit = async () => {
    const e: Record<string, string> = {}
    if (f.name.trim().split(/\s+/).length < 2) e.name = 'اكتب الاسم ثنائيًا على الأقل'
    if (!/^\+?\d{10,14}$/.test(digits(f.phone))) e.phone = 'اكتب رقم هاتف صحيح من 10 أرقام على الأقل'
    if (!f.birthDate) e.birthDate = 'اختر تاريخ الميلاد'
    else if (f.birthDate > today()) e.birthDate = 'تاريخ الميلاد لا يكون في المستقبل'
    setErr(e)
    if (Object.keys(e).length) return
    if (dup.length && !old && !(await confirmDialog({ title: 'رقم الهاتف مسجل من قبل', body: <>الرقم مسجل باسم <b>{dup.map((p) => p.name).join('، ')}</b>. سجّل ملفًا جديدًا فقط إذا كان مريضًا مختلفًا، مثل فرد من نفس الأسرة.</>, confirm: 'تسجيل ملف جديد' }))) return
    const clean = { ...f, name: f.name.trim().replace(/\s+/g, ' '), phone: digits(f.phone), phone2: digits(f.phone2) }
    run(() => {
      const pid = id ?? createPatient(clean)
      if (id) updatePatient(id, clean)
      onClose()
      if (onSaved) onSaved(pid)
      else if (!id) nav(`/patients/${pid}`)
    }, id ? 'تم حفظ بيانات المريض' : 'تم تسجيل المريض')
  }
  return (
    <FormModal size="lg" title={old ? 'تعديل بيانات المريض' : 'تسجيل مريض جديد'} sub={old?.number} onClose={onClose} onSubmit={submit} submit={old ? 'حفظ التعديلات' : 'تسجيل المريض'}>
      <Row><Field label="الاسم بالكامل" required error={err.name}><Input autoFocus value={f.name} invalid={!!err.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="النوع"><Select value={f.gender} onChange={(e) => set('gender', e.target.value as Patient['gender'])} options={[['male', 'ذكر'], ['female', 'أنثى']]} /></Field></Row>
      <Row cols={3}><Field label="الهاتف" required error={err.phone}><Input type="tel" dir="ltr" className="text-end" value={f.phone} invalid={!!err.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="هاتف آخر"><Input type="tel" dir="ltr" className="text-end" value={f.phone2} onChange={(e) => set('phone2', e.target.value)} /></Field>
        <Field label="تاريخ الميلاد" required error={err.birthDate} hint={f.birthDate ? `العمر: ${fmtAge(f.birthDate)}` : undefined}><Input type="date" max={today()} value={f.birthDate} invalid={!!err.birthDate} onChange={(e) => set('birthDate', e.target.value)} /></Field></Row>
      {!!dup.length && <Alert>هذا الرقم مسجل للمريض {dup.map((p) => <button type="button" key={p.id} className="font-bold underline" onClick={() => { onClose(); if (onSaved) onSaved(p.id); else nav(`/patients/${p.id}`) }}>{p.name} ({p.number})</button>)}. اضغط على الاسم لاستخدام ملفه الحالي.</Alert>}
      <Field label="العنوان"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
      <h3 className="border-t pt-3 font-semibold">البيانات الطبية</h3>
      <Row><Field label="الحساسية"><TagInput value={f.allergies} onChange={(v) => set('allergies', v)} suggestions={['البنسلين', 'اللاتكس', 'الأسبرين', 'المخدر الموضعي']} placeholder="اكتب مادة أخرى" /></Field>
        <Field label="الأمراض المزمنة"><TagInput value={f.chronic} onChange={(v) => set('chronic', v)} suggestions={['السكري', 'ضغط الدم المرتفع', 'أمراض القلب', 'سيولة الدم']} placeholder="اكتب مرضًا آخر" /></Field></Row>
      <Row><Field label="الأدوية الحالية"><Textarea rows={2} value={f.medications} onChange={(e) => set('medications', e.target.value)} /></Field><Field label="التاريخ المرضي"><Textarea rows={2} value={f.medicalHistory} onChange={(e) => set('medicalHistory', e.target.value)} /></Field></Row>
      <Row><Field label="إجراءات أسنان سابقة"><Textarea rows={2} value={f.previousDental} onChange={(e) => set('previousDental', e.target.value)} /></Field><Field label="ملاحظات مهمة للطبيب"><Textarea rows={2} value={f.clinicalNotes} onChange={(e) => set('clinicalNotes', e.target.value)} /></Field></Row>
      <Row><Field label="اسم جهة اتصال للطوارئ"><Input value={f.emergencyName} onChange={(e) => set('emergencyName', e.target.value)} /></Field><Field label="هاتف الطوارئ"><Input type="tel" dir="ltr" className="text-end" value={f.emergencyPhone} onChange={(e) => set('emergencyPhone', e.target.value)} /></Field></Row>
    </FormModal>
  )
}

export function AppointmentForm({ id, onClose, ...init }: D<'appointment'>) {
  const db = useDB(), old = byId(db.appointments, id), s = db.settings
  const [f, setF] = useState(() => {
    const dentistId = old?.dentistId ?? init.dentistId ?? ''
    return { patientId: old?.patientId ?? init.patientId ?? '', dentistId, roomId: old?.roomId ?? init.roomId ?? byId(db.employees, dentistId)?.roomIds?.[0] ?? '', date: old?.date ?? init.date ?? today(), start: old?.start ?? init.start ?? '', duration: old?.duration ?? s.defaultDuration, type: old?.type ?? s.appointmentTypes[0] ?? 'كشف', notes: old?.notes ?? '' }
  })
  const [tried, setTried] = useState(false), [force, setForce] = useState(false)
  const set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setForce(false) }
  const { conflicts, warnings } = checkSlot(db, { ...f, id })
  const slots = f.dentistId ? freeSlots(db, { ...f, ignore: id }) : []
  const nextDay = () => { for (let i = 1; i < 30; i++) { const d = addDays(f.date, i); if (freeSlots(db, { ...f, date: d, ignore: id }).length) return set({ date: d, start: '' }) } }
  const past = f.date < today() && !old
  const submit = () => {
    setTried(true)
    if (!f.patientId || !f.dentistId || !f.roomId || !f.start || past) return
    if (conflicts.length && !force) return
    run(() => { saveAppointment(f, id, force); onClose() }, id ? 'تم تعديل الموعد' : 'تم حجز الموعد')
  }
  const req = (v: string) => (tried && !v ? 'مطلوب' : undefined)
  return (
    <FormModal size="lg" title={old ? 'تعديل الموعد' : 'حجز موعد جديد'} sub={old?.number} onClose={onClose} onSubmit={submit} submit={old ? 'حفظ الموعد' : 'حجز الموعد'}>
      <Field label="المريض" required error={req(f.patientId)}><PatientPicker value={f.patientId} onChange={(v) => set({ patientId: v })} invalid={tried && !f.patientId} disabled={!!old} /></Field>
      <Row cols={3}>
        <Field label="الطبيب" required error={req(f.dentistId)} hint={byId(db.employees, f.dentistId)?.specialty}><DentistSelect value={f.dentistId} invalid={tried && !f.dentistId} onChange={(v) => set({ dentistId: v, roomId: byId(db.employees, v)?.roomIds?.[0] ?? f.roomId })} /></Field>
        <Field label="الغرفة" required error={req(f.roomId)}><Select value={f.roomId} invalid={tried && !f.roomId} placeholder="اختر الغرفة" onChange={(e) => set({ roomId: e.target.value })} options={s.rooms.map((r) => [r.id, r.name] as const)} /></Field>
        <Field label="نوع الموعد"><Select value={f.type} onChange={(e) => set({ type: e.target.value })} options={s.appointmentTypes.map((t) => [t, t] as const)} /></Field>
      </Row>
      <Row cols={3}>
        <Field label="التاريخ" required error={past ? 'اختر تاريخ اليوم أو بعده' : undefined} hint={f.date ? fmtWeekday(f.date) : undefined}><Input type="date" value={f.date} min={old ? undefined : today()} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field>
        <Field label="وقت البداية" required error={req(f.start)}><Input type="time" step={300} value={f.start} invalid={tried && !f.start} onChange={(e) => set({ start: e.target.value })} /></Field>
        <Field label="المدة"><Select value={String(f.duration)} onChange={(e) => set({ duration: Number(e.target.value) })} options={[...new Set([15, 30, 45, 60, 75, 90, 120, f.duration])].sort((a, b) => a - b).map((m) => [String(m), `${m} دقيقة`] as const)} /></Field>
      </Row>
      {f.dentistId && f.roomId && (
        <div><p className="mb-1.5 text-[13px] font-medium text-soft">الأوقات المتاحة للطبيب والغرفة</p>
          {slots.length ? <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">{slots.map((t) => <button type="button" key={t} aria-pressed={f.start === t} onClick={() => set({ start: t })} className={cx('tnum min-h-8.5 rounded-lg border px-2.5 text-[13px]', f.start === t ? 'border-navy bg-navy text-white' : 'border-[#cbd5e1] hover:border-brand')}>{fmtTime(t)}</button>)}</div>
            : <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-soft">لا توجد أوقات متاحة في هذا اليوم.<Button size="sm" variant="outline" onClick={nextDay}>أقرب يوم متاح</Button></div>}
        </div>
      )}
      {!!conflicts.length && <Alert tone="red"><b>يوجد تعارض</b><ul className="list-inside list-disc">{conflicts.map((c) => <li key={c}>{c}</li>)}</ul><div className="mt-1.5"><Check2 checked={force} onChange={setForce} label="احجز رغم التعارض" /></div></Alert>}
      {!!warnings.length && f.start && <Alert>{warnings.join('، ')}</Alert>}
      <Field label="ملاحظات"><Textarea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
    </FormModal>
  )
}

export function AppointmentView({ id, onClose }: D<'appointmentView'>) {
  const db = useDB(), nav = useNavigate(), a = byId(db.appointments, id)
  if (!a) return null
  const p = byId(db.patients, a.patientId), d = byId(db.employees, a.dentistId)
  const go = (s: AppointmentStatus) => run(() => setAppointmentStatus(id, s), `${p?.name}: ${APPT[s].label}`)
  const inv = db.invoices.find((i) => i.appointmentId === id && !i.cancelled)
  const live = !['completed', 'cancelled', 'no_show'].includes(a.status)
  return (
    <Modal title={p?.name ?? 'موعد'} sub={`${a.number}\u200F، ${p?.phone}`} onClose={onClose} footer={<>
      <Button variant="softDanger" className="me-auto" onClick={async () => { if (await confirmDialog({ title: 'حذف الموعد؟', body: 'استخدم الإلغاء إذا أردت الاحتفاظ بالموعد في التقارير.', confirm: 'حذف الموعد', danger: true })) run(() => { deleteAppointment(id); onClose() }, 'تم حذف الموعد') }}>حذف</Button>
      <Button variant="outline" icon={Pencil} onClick={() => { onClose(); openDialog('appointment', { id }) }}>{a.status === 'completed' ? 'تعديل' : 'تعديل أو نقل'}</Button>
      {live || a.status === 'completed' ? <Button variant="teal" icon={Play} onClick={() => run(() => { const v = startSession(id); onClose(); nav(`/clinical/${v}`) })}>{a.status === 'completed' ? 'فتح الزيارة' : a.status === 'in_session' ? 'متابعة الجلسة' : 'بدء الجلسة'}</Button> : null}
    </>}>
      <fieldset className="mb-4"><legend className="mb-1.5 text-[13px] font-medium text-soft">حالة الموعد</legend>
        <div className="flex flex-wrap gap-1.5">{(Object.keys(APPT) as AppointmentStatus[]).map((s) => <button type="button" key={s} aria-pressed={a.status === s} onClick={() => a.status !== s && go(s)} className={cx('min-h-9 rounded-full border px-3.5 text-[13.5px]', a.status === s ? 'border-navy bg-navy text-white' : 'border-[#cbd5e1] hover:bg-tint')}>{APPT[s].label}</button>)}</div>
      </fieldset>
      <Dl rows={[
        ['الموعد', `${fmtDate(a.date)}، ${fmtTime(a.start)} – ${fmtTime(fromMin(toMin(a.start) + a.duration))}`], ['الطبيب', d?.name], ['نوع الموعد', a.type + (a.walkIn ? ' (بدون موعد)' : '')],
        a.arrivedAt && ['وقت الوصول', fmtTime(timeOf(a.arrivedAt))], a.startedAt && ['بداية الجلسة', fmtTime(timeOf(a.startedAt))], a.completedAt && ['نهاية الجلسة', fmtTime(timeOf(a.completedAt))], a.notes && ['ملاحظات الحجز', a.notes],
      ]} />
      {!!p?.allergies.length && <Alert tone="red" className="mt-3">حساسية من: {p.allergies.join('، ')}</Alert>}
      <Row><Field label="الغرفة" className="mt-3"><Select value={a.roomId} onChange={(e) => patchAppointment(id, { roomId: e.target.value })} options={db.settings.rooms.map((r) => [r.id, r.name] as const)} /></Field><Field label="ملاحظات الاستقبال" className="mt-3"><Input defaultValue={a.receptionNotes} onBlur={(e) => e.target.value !== a.receptionNotes && patchAppointment(id, { receptionNotes: e.target.value })} /></Field></Row>
      <div className="mt-4 flex flex-wrap gap-2">{live && <WhatsApp size="sm" label="تذكير واتساب" patientId={a.patientId} kind="appointment" refId={id} text={() => MSG.appointment(db, a)} />}<Button size="sm" variant="outline" icon={FolderOpen} onClick={() => { onClose(); nav(`/patients/${a.patientId}`) }}>ملف المريض</Button>
        {inv ? <Button size="sm" variant="outline" icon={Printer} onClick={() => { onClose(); nav(`/billing/${inv.id}`) }}>الفاتورة {inv.number}</Button> : <Button size="sm" variant="outline" icon={Receipt} onClick={() => { onClose(); openDialog('invoice', { patientId: a.patientId, dentistId: a.dentistId, appointmentId: id }) }}>إصدار فاتورة</Button>}
        <Button size="sm" variant="outline" icon={CalendarClock} onClick={() => { onClose(); openDialog('appointment', { patientId: a.patientId, dentistId: a.dentistId, date: addDays(today(), 7) }) }}>حجز متابعة</Button></div>
    </Modal>
  )
}

export function WalkInForm({ patientId, onClose }: D<'walkIn'>) {
  const db = useDB(), s = db.settings
  const n = new Date(), start = fromMin(Math.floor((n.getHours() * 60 + n.getMinutes()) / 5) * 5)
  const [f, set] = useState({ patientId: patientId ?? '', dentistId: '', roomId: '', type: s.appointmentTypes[0] ?? 'كشف', receptionNotes: '' })
  const [bill, setBill] = useState(true), [tried, setTried] = useState(false)
  const d = byId(db.employees, f.dentistId)
  const busy = (rid: ID) => db.appointments.some((a) => a.date === today() && a.status === 'in_session' && a.roomId === rid)
  const submit = () => {
    setTried(true)
    if (!f.patientId || !f.dentistId || !f.roomId) return
    run(() => {
      const appointmentId = saveAppointment({ ...f, date: today(), start, duration: s.defaultDuration, notes: '', walkIn: true, status: 'waiting' }, undefined, true)
      onClose()
      if (bill && d) {
        const exam = db.treatments.find((t) => t.name === 'كشف واستشارة') ?? db.treatments[0]
        const inv = saveInvoice({ patientId: f.patientId, dentistId: d.id, appointmentId, date: today(), dueDate: today(), discount: 0, notes: '', items: [{ id: `li_${appointmentId}`, serviceId: exam?.id, name: exam?.name ?? 'كشف', teeth: [], price: d.consultationFee ?? exam?.price ?? 0, qty: 1, discount: 0 }] })
        openDialog('payment', { invoiceId: inv })
      }
    }, 'تم تسجيل حضور المريض')
  }
  return (
    <FormModal title="حضور بدون موعد" sub={`الآن ${fmtTime(start)}`} onClose={onClose} onSubmit={submit} submit={bill ? 'تسجيل وتحصيل الكشف' : 'تسجيل الحضور'}>
      <Field label="المريض" required error={tried && !f.patientId ? 'مطلوب' : undefined}><PatientPicker value={f.patientId} onChange={(v) => set((x) => ({ ...x, patientId: v }))} /></Field>
      <Row><Field label="الطبيب" required error={tried && !f.dentistId ? 'مطلوب' : undefined}><DentistSelect value={f.dentistId} onChange={(v) => set({ ...f, dentistId: v, roomId: byId(db.employees, v)?.roomIds?.[0] ?? f.roomId })} /></Field>
        <Field label="الغرفة" required error={tried && !f.roomId ? 'مطلوب' : undefined}><Select value={f.roomId} placeholder="اختر الغرفة" onChange={(e) => set({ ...f, roomId: e.target.value })} options={s.rooms.map((r) => [r.id, `${r.name}${busy(r.id) ? ' (مشغولة الآن)' : ''}`] as const)} /></Field></Row>
      <Field label="سبب الزيارة"><Segmented label="سبب الزيارة" value={f.type} onChange={(v) => set({ ...f, type: v })} options={s.appointmentTypes.slice(0, 4).concat(s.appointmentTypes.at(-1) ?? []).filter((x, i, a) => a.indexOf(x) === i).map((t) => [t, t] as const)} /></Field>
      <Field label="ملاحظات الاستقبال"><Textarea rows={2} value={f.receptionNotes} onChange={(e) => set({ ...f, receptionNotes: e.target.value })} /></Field>
      <Check2 checked={bill} onChange={setBill} label={`إصدار فاتورة كشف${d ? ` بقيمة ${d.consultationFee} ج.م` : ''}`} />
    </FormModal>
  )
}

export function EmployeeForm({ id, onClose }: D<'employee'>) {
  const db = useDB(), old = byId(db.employees, id)
  const [f, setF] = useState<Omit<Employee, 'id'>>(() => old ?? { name: '', role: 'dentist', phone: '', email: '', active: true, schedule: { days: [6, 0, 1, 2, 3], from: db.settings.hours.from, to: db.settings.hours.to }, specialty: '', roomIds: [], consultationFee: 300, commissionRate: 30 })
  const [tried, setTried] = useState(false)
  const set = (p: Partial<Employee>) => setF((x) => ({ ...x, ...p }))
  const D = f.role === 'dentist'
  const badTime = f.schedule.from >= f.schedule.to
  const submit = () => {
    setTried(true)
    if (!f.name.trim() || badTime || !f.schedule.days.length) return
    const { specialty, roomIds, consultationFee, commissionRate, ...base } = f
    run(() => { saveEmployee(D ? { ...base, specialty: specialty ?? '', roomIds: roomIds ?? [], consultationFee: consultationFee ?? 0, commissionRate: Math.min(100, commissionRate ?? 0) } : base, id); onClose() }, 'تم حفظ بيانات الموظف')
  }
  return (
    <FormModal size="lg" title={old ? 'تعديل بيانات الموظف' : 'إضافة موظف'} onClose={onClose} onSubmit={submit} submit="حفظ" extra={<Check2 checked={f.active} onChange={(v) => set({ active: v })} label="على رأس العمل" />}>
      <Row><Field label="الاسم" required error={tried && !f.name.trim() ? 'مطلوب' : undefined}><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field><Field label="الوظيفة"><Select value={f.role} disabled={!!old} onChange={(e) => set({ role: e.target.value as Role })} options={Object.entries(ROLE)} /></Field></Row>
      <Row><Field label="الهاتف"><Input type="tel" dir="ltr" className="text-end" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Field><Field label="البريد الإلكتروني"><Input type="email" dir="ltr" className="text-end" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field></Row>
      {D && <><Row cols={3}><Field label="التخصص"><Input value={f.specialty ?? ''} onChange={(e) => set({ specialty: e.target.value })} /></Field><Field label="قيمة الكشف"><NumberInput suffix="ج.م" value={f.consultationFee ?? ''} onValue={(v) => set({ consultationFee: v || 0 })} /></Field><Field label="نسبة العمولة"><NumberInput suffix="%" max={100} value={f.commissionRate ?? ''} onValue={(v) => set({ commissionRate: v || 0 })} /></Field></Row>
        <fieldset><legend className="mb-1.5 text-[13px] font-medium text-soft">الغرف المخصصة</legend><div className="flex flex-wrap gap-x-5 gap-y-2">{db.settings.rooms.map((r) => <Check2 key={r.id} label={r.name} checked={!!f.roomIds?.includes(r.id)} onChange={(v) => set({ roomIds: v ? [...(f.roomIds ?? []), r.id] : f.roomIds?.filter((x) => x !== r.id) })} />)}</div></fieldset></>}
      <fieldset><legend className="mb-1.5 text-[13px] font-medium text-soft">أيام العمل</legend><div className="flex flex-wrap gap-1.5">{[6, 0, 1, 2, 3, 4, 5].map((d) => { const on = f.schedule.days.includes(d); return <button type="button" key={d} aria-pressed={on} onClick={() => set({ schedule: { ...f.schedule, days: on ? f.schedule.days.filter((x) => x !== d) : [...f.schedule.days, d] } })} className={cx('min-h-9 rounded-lg border px-3 text-[13.5px]', on ? 'border-navy bg-navy text-white' : 'border-[#cbd5e1]')}>{WEEKDAYS[d]}</button> })}</div>{tried && !f.schedule.days.length && <p className="mt-1 text-[12.5px] text-[#b42318]">اختر يومًا واحدًا على الأقل</p>}</fieldset>
      <Row><Field label="من" error={badTime ? 'وقت البداية قبل النهاية' : undefined}><Input type="time" value={f.schedule.from} onChange={(e) => set({ schedule: { ...f.schedule, from: e.target.value } })} /></Field><Field label="إلى"><Input type="time" value={f.schedule.to} onChange={(e) => set({ schedule: { ...f.schedule, to: e.target.value } })} /></Field></Row>
    </FormModal>
  )
}
