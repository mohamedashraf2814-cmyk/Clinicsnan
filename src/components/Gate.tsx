import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, Printer, Trash2, UserRoundCog } from 'lucide-react'
import { Jaw, smileMetrics, type SmileSize } from './Smile'
import { Mark } from './Mark'
import { Button, Field, IconButton, Input, NumberInput, Roll, Segmented, Select, cx } from './ui'
import { useCurrentUser, useDB } from '../store/db'
import { printDoc, run, toast } from '../store/ui'
import { canRunShifts, openShift, openShifts } from '../services/billing'
import { completeSetup } from '../services/system'
import { openDialog } from '../dialogs/open'
import { ShiftDoc } from '../print/docs'
import { homeOf } from '../nav'
import { shiftSummary } from '../lib/finance'
import { BRAND } from '../lib/brand'
import { fmtDate, fmtTime, fmtWeekday, money, timeOf, today } from '../lib/format'

type Phase = 'closed' | 'opening' | 'closing' | 'gone'
const quiet = () => document.documentElement.classList.contains('no-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches
export const greeting = (h = new Date().getHours()) => (h < 5 ? 'مساء النور' : h < 12 ? 'صباح الخير' : 'مساء الخير')
export const firstName = (n: string) => n.replace(/^د\.\s*/, '').split(' ')[0]

/** النظام كله خلف وردية مفتوحة: تنفتح الابتسامة مع الوردية وتنغلق بإغلاقها */
export function useGate() {
  const db = useDB(), ready = !!db.settings.clinicName, open = ready && openShifts(db).length > 0
  const [phase, setPhase] = useState<Phase>(open ? 'gone' : 'closed'), was = useRef(open)
  useEffect(() => {
    if (was.current === open) return
    was.current = open
    if (quiet()) return setPhase(open ? 'gone' : 'closed')
    setPhase(open ? 'opening' : 'closing')
    const t = setTimeout(() => setPhase(open ? 'gone' : 'closed'), open ? 1250 : 850)
    return () => clearTimeout(t)
  }, [open])
  // عند الإغلاق يبقى التطبيق خلف البوابة حتى تنطبق
  const now: Phase = open && phase === 'closed' ? 'opening' : !open && phase === 'gone' ? 'closing' : phase
  return { phase: now, showApp: open || now === 'closing', ready }
}

function useSize(): SmileSize {
  const read = () => ({ w: document.documentElement.clientWidth || innerWidth, h: innerHeight })
  const [s, set] = useState(read)
  // لوحة مفاتيح الموبايل تغيّر الارتفاع فقط؛ لا نعيد رسم الابتسامة بسببها
  useEffect(() => { const f = () => set((o) => { const n = read(); return n.w !== o.w || n.h > o.h ? n : o }); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  return { ...s, seam: Math.round(s.h * (s.w < 640 ? 0.33 : 0.4)) }
}

export function Gate({ phase, ready }: { phase: Phase; ready: boolean }) {
  const size = useSize(), m = smileMetrics(size), all = m.half, [lit, setLit] = useState(1), [spread, setSpread] = useState(false), [now, setNow] = useState(() => new Date())
  const user = useCurrentUser(), { clinicName } = useDB().settings
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10000); return () => clearInterval(t) }, [])
  const light = (n: number) => { setSpread(false); setLit(Math.min(all, n)) }
  /** ينوّر الأسنان من المنتصف للأطراف ثم ينفذ */
  const shine = (then: () => void) => { setSpread(true); setLit(all); setTimeout(then, quiet() ? 0 : all * 95 + 380) }
  return (
    <div className={cx('gate fixed inset-0 z-[45] overflow-hidden text-white', `gate-${phase}`)} role="dialog" aria-label={ready ? 'فتح الوردية' : 'إعداد العيادة'}>
      <div className="gate-back absolute inset-0 bg-[#04142b]" />
      <div className="gate-upper absolute inset-0">
        <Jaw size={size} lit={lit} spread={spread} />
        <div className="absolute inset-x-0 top-0 flex flex-col items-center justify-center px-5 text-center" style={{ height: size.seam - m.toothH - m.gum - m.depth * 0.25 }}>
          <div className="flex items-center gap-2.5 text-[#a9c4de]"><Mark size={30} bare />{clinicName || BRAND}</div>
          <h1 className="mt-1.5 text-[27px] leading-tight font-bold sm:text-[42px]">{ready ? `${greeting(now.getHours())} يا ${firstName(user.name)}` : 'أهلًا بك في عيادتك'}</h1>
          <p className="mt-1 text-[#a9c4de] sm:text-[17px]">{ready ? `${fmtWeekday(today())} ${fmtDate(today())}، ${fmtTime(`${now.getHours()}:${now.getMinutes()}`)}` : 'خطوتان ونبدأ العمل'}</p>
        </div>
      </div>
      <div className="gate-lower absolute inset-0">
        <Jaw size={size} lower lit={lit} spread={spread} />
        <div className="absolute inset-x-0 bottom-0 overflow-y-auto overscroll-contain px-5 pb-[max(20px,env(safe-area-inset-bottom))]" style={{ top: size.seam + m.toothH * 0.84 + m.gum + 12 }}>
          <div className="mx-auto max-w-3xl">{ready ? <ShiftStart light={light} all={all} shine={shine} /> : <Setup light={light} all={all} />}</div>
        </div>
      </div>
    </div>
  )
}

const GateField = ({ children, ...p }: Parameters<typeof Field>[0]) => <Field {...p} className={cx('on-navy', p.className)}>{children}</Field>
const Go = ({ children, busy }: { children: ReactNode; busy?: boolean }) => <button type="submit" disabled={busy} className="gate-go group flex min-h-13 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#ff8a7a] px-7 text-[17px] font-bold text-[#2b0f12] sm:w-auto">{children}<ArrowLeft size={20} className="transition-transform duration-300 group-hover:-translate-x-1.5" /></button>
const LIGHT = 'text-white hover:bg-white/10 hover:text-white'

function ShiftStart({ light, all, shine }: { light: (n: number) => void; all: number; shine: (f: () => void) => void }) {
  const nav = useNavigate(), db = useDB(), user = useCurrentUser(), s = db.settings, last = db.shifts.filter((x) => x.status === 'closed').at(-1), sum = last && shiftSummary(db, last)
  const staff = db.employees.filter((e) => e.active && ['receptionist', 'accountant', 'manager', 'admin'].includes(e.role))
  const [f, set] = useState({ register: s.registers[0] ?? '', name: new Date().getHours() < 16 ? 'الصباحية' : 'المسائية', employeeId: user.id, openingCash: '' as number | '', notes: '' }), [busy, setBusy] = useState(false)
  useEffect(() => { set((x) => ({ ...x, employeeId: staff.some((e) => e.id === user.id) ? user.id : staff[0]?.id ?? '' })) }, [user.id])
  useEffect(() => { if (!busy) light(f.openingCash === '' ? 1 : all - 1) }, [f.openingCash, all])
  const go = () => {
    if (busy) return
    if (f.openingCash === '') return toast('اكتب النقدية الموجودة في الدرج الآن، أو صفر', 'error')
    setBusy(true)
    shine(() => { nav(homeOf(user.role)); if (!run(() => openShift({ ...f, openingCash: Number(f.openingCash) }))) setBusy(false) })
  }
  const other = db.employees.length > 1 && <button type="button" onClick={() => openDialog('user', {})} className="inline-flex min-h-10 items-center gap-1.5 text-[#a9c4de] hover:text-white"><UserRoundCog size={16} />تبديل المستخدم</button>
  if (!canRunShifts()) return <div className="py-3 text-center"><p className="text-[18px] font-semibold">اليوم لم يبدأ بعد</p><p className="mt-1 mb-2 text-[#a9c4de]">فتح الوردية من مسؤولية الاستقبال أو الحسابات أو الإدارة.</p>{other}</div>
  const quick = [0, 500, 1000, ...(last?.countedCash && ![500, 1000].includes(last.countedCash) ? [last.countedCash] : [])]
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); go() }} className="space-y-4">
      <p className="text-center text-[17px] font-semibold">افتح الوردية ليبدأ اليوم</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.2fr_1fr_1.2fr]">
        <GateField label="المسؤول"><Select value={f.employeeId} onChange={(e) => set({ ...f, employeeId: e.target.value })} options={staff.map((e) => [e.id, e.name] as const)} /></GateField>
        <GateField label="الوردية"><Select value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} options={['الصباحية', 'المسائية', 'يوم كامل'].map((n) => [n, n] as const)} /></GateField>
        <GateField label="النقدية في الدرج" className="col-span-2 sm:col-span-1"><NumberInput suffix="ج.م" value={f.openingCash} onValue={(v) => set({ ...f, openingCash: v })} placeholder="0" className="text-[17px] font-bold" /></GateField>
        {s.registers.length > 1 && <GateField label="الخزينة" className="col-span-2 sm:col-span-1"><Select value={f.register} onChange={(e) => set({ ...f, register: e.target.value })} options={s.registers.map((r) => [r, r] as const)} /></GateField>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">{quick.map((n, i) => <button type="button" key={n} aria-pressed={f.openingCash === n} onClick={() => set({ ...f, openingCash: n })} className={cx('min-h-9 rounded-full border px-4 text-[14px] transition-colors', f.openingCash === n ? 'border-white bg-white font-semibold text-navy' : 'border-white/30 hover:border-white')}>{n === 0 ? 'الدرج فارغ' : i === 3 ? `رصيد آخر إغلاق ${money(n)}` : money(n)}</button>)}</div>
      <div className="flex justify-center"><Go busy={busy}>افتح الوردية</Go></div>
      {last && sum ? <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 border-t border-white/12 pt-3 text-[14px] text-[#a9c4de]"><span>{last.number} أُغلقت {fmtTime(timeOf(last.closedAt ?? last.openedAt))}</span><span>تحصيل <b className="text-white"><Roll>{money(sum.collections)}</Roll></b></span><span>{sum.difference ? <b className="text-[#ffb4a8]">{sum.difference < 0 ? 'عجز' : 'زيادة'} {money(Math.abs(sum.difference))}</b> : 'بدون فروق'}</span><button type="button" onClick={() => printDoc(`تقرير ${last.number}`, <ShiftDoc shift={last} />)} className="inline-flex min-h-10 items-center gap-1.5 hover:text-white"><Printer size={16} />تقرير الوردية</button>{other}</div> : <div className="text-center text-[14px]">{other}</div>}
    </form>
  )
}

const blank = { name: '', specialty: '', fee: 300 as number | '', rate: 30 as number | '' }
function Setup({ light, all }: { light: (n: number) => void; all: number }) {
  const [step, setStep] = useState<1 | 2>(1), [tried, setTried] = useState(false)
  const [f, set] = useState({ clinicName: BRAND, owner: '', phone: '', rooms: '2' }), [docs, setDocs] = useState([{ ...blank }])
  const named = docs.filter((d) => d.name.trim())
  useEffect(() => light(1 + (f.owner.trim() ? 2 : 0) + (step === 2 && named.length ? all : 0)), [f, step, named.length, all])
  const upd = (n: number, p: Partial<(typeof docs)[number]>) => setDocs(docs.map((d, i) => (i === n ? { ...d, ...p } : d)))
  const submit = () => {
    setTried(true)
    if (step === 1) { if (f.clinicName.trim() && f.owner.trim()) { setStep(2); setTried(false) } return }
    if (!named.length) return
    run(() => completeSetup({ clinicName: f.clinicName, owner: f.owner, phone: f.phone, rooms: Number(f.rooms), dentists: named.map((d) => ({ ...d, fee: Number(d.fee) || 0, rate: Math.min(100, Number(d.rate) || 0) })) }))
  }
  const need = (v: string) => (tried && !v.trim() ? 'مطلوب' : undefined)
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); submit() }} className="space-y-4 pt-1">
      {step === 1 ? <div key="1" className="animate-sheet space-y-3">
        <div className="grid gap-3 sm:grid-cols-2"><GateField label="اسم العيادة" error={need(f.clinicName)}><Input value={f.clinicName} onChange={(e) => set({ ...f, clinicName: e.target.value })} /></GateField><GateField label="اسمك (مدير النظام)" error={need(f.owner)}><Input value={f.owner} onChange={(e) => set({ ...f, owner: e.target.value })} /></GateField></div>
        <div className="grid gap-3 sm:grid-cols-2"><GateField label="هاتف العيادة"><Input type="tel" dir="ltr" className="text-end" value={f.phone} onChange={(e) => set({ ...f, phone: e.target.value })} /></GateField><div><p className="mb-1 text-[13px] font-medium text-[#c9dbec]">عدد غرف الكشف</p><Segmented label="عدد الغرف" value={f.rooms} onChange={(rooms) => set({ ...f, rooms })} options={['1', '2', '3', '4', '5', '6'].map((n) => [n, n] as const)} /></div></div>
      </div> : <div key="2" className="animate-sheet space-y-3">
        <p className="text-center text-[17px] font-semibold">من الأطباء في {f.clinicName}؟</p>
        {docs.map((d, n) => <div key={n} className="grid grid-cols-2 items-end gap-2.5 sm:grid-cols-[1.6fr_1.3fr_1fr_.8fr_auto]"><GateField label="اسم الطبيب" className="col-span-2 sm:col-span-1" error={n === 0 && tried && !named.length ? 'أضف طبيبًا واحدًا على الأقل' : undefined}><Input value={d.name} onChange={(e) => upd(n, { name: e.target.value })} /></GateField><GateField label="التخصص" className="col-span-2 sm:col-span-1"><Input value={d.specialty} onChange={(e) => upd(n, { specialty: e.target.value })} /></GateField><GateField label="قيمة الكشف"><NumberInput suffix="ج.م" value={d.fee} onValue={(fee) => upd(n, { fee })} /></GateField><GateField label="العمولة"><NumberInput suffix="%" value={d.rate} onValue={(rate) => upd(n, { rate })} /></GateField>{docs.length > 1 && <IconButton icon={Trash2} label="حذف الطبيب" className={LIGHT} onClick={() => setDocs(docs.filter((_, i) => i !== n))} />}</div>)}
        <div className="flex justify-center"><Button variant="ghost" size="sm" icon={Plus} className={LIGHT} onClick={() => setDocs([...docs, { ...blank }])}>طبيب آخر</Button></div>
      </div>}
      <div className="flex flex-wrap items-center justify-center gap-3"><Go>{step === 1 ? 'التالي: الأطباء' : 'حفظ والانتقال للوردية'}</Go>{step === 2 && <Button variant="ghost" className={LIGHT} onClick={() => setStep(1)}>رجوع</Button>}</div>
    </form>
  )
}
