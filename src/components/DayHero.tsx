import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarPlus, Check, Tags, UserPlus, Wallet } from 'lucide-react'
import { useCurrentUser, useDB } from '../store/db'
import { firstName, greeting } from './Gate'
import { openDialog } from '../dialogs/open'
import { openShifts } from '../services/billing'
import { byId } from '../lib/finance'
import { fmtDate, fmtTime, fmtWeekday, plural, toMin, today } from '../lib/format'
import { cx } from './ui'
import { canOpen } from '../nav'

/** لون السماء يتبع ساعة العمل الحالية */
const SKY: [number, string, string][] = [[5, '#0b2545', '#1f4a80'], [9, '#0c5f7c', '#d9806a'], [16, '#0b5d80', '#0f8f8a'], [19, '#1b2f5f', '#b8525a'], [25, '#081a31', '#1f4a80']]
export function DayHero({ children }: { children?: ReactNode }) {
  const db = useDB(), user = useCurrentUser(), T = today(), [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t) }, [])
  const h = now.getHours() + now.getMinutes() / 60, sky = SKY.find((s) => h < s[0]) ?? SKY[4], from = toMin(db.settings.hours.from) / 60, to = toMin(db.settings.hours.to) / 60
  const day = h >= from && h <= to, k = day ? (h - from) / (to - from) : 0.5, a = Math.PI * k, x = 165 + 135 * Math.cos(a), y = 128 - Math.sin(a) * 96
  const next = db.appointments.filter((p) => p.date === T && p.status === 'confirmed' && toMin(p.start) / 60 >= h).sort((p, q) => p.start.localeCompare(q.start))[0], shift = openShifts(db)[0]
  const up = shift ? Math.max(0, Math.floor((now.getTime() - Date.parse(shift.openedAt)) / 6e4)) : 0
  return (
    <section className="relative overflow-hidden rounded-[22px] text-white" style={{ background: `linear-gradient(200deg, ${sky[1]} 25%, ${sky[2]} 140%)` }}>
      <svg viewBox="0 0 330 150" aria-hidden className="absolute end-0 bottom-0 h-[88%] max-w-[60%] max-sm:end-3 max-sm:top-3 max-sm:h-16" preserveAspectRatio="xMinYMax meet">
        <path d="M30 128A135 96 0 0 1 300 128" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="2" strokeDasharray="1 8" strokeLinecap="round" />
        {day && <path className="draw" pathLength={1} d={`M300 128A135 96 0 0 0 ${x} ${y}`} fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="2.5" strokeLinecap="round" />}
        <g className="hero-sun"><circle cx={x} cy={y} r="27" fill={day ? '#ffd27a' : '#dfe9f7'} opacity=".22" className="hero-halo" /><circle cx={x} cy={y} r="17" fill={day ? '#ffd27a' : '#eef4fb'} /><path d={`M${x - 8} ${y + 1}q8 8 16 0`} fill="none" stroke="#0b2545" strokeWidth="2.6" strokeLinecap="round" /></g>
        <path d="M14 129H316" stroke="#fff" strokeOpacity=".4" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className="relative p-5 sm:p-7">
        <p className="text-white/85">{fmtWeekday(T)} {fmtDate(T)}</p>
        <h1 className="mt-0.5 text-[26px] leading-tight font-bold sm:text-[34px]">{greeting(now.getHours())} يا {firstName(user.name)}</h1>
        <p className="mt-2 max-w-[38ch] text-[15.5px] text-white/95">{next ? `الموعد القادم ${fmtTime(next.start)} مع ${byId(db.patients, next.patientId)?.name}.` : 'لا توجد مواعيد متبقية اليوم.'} {shift && (up < 1 ? 'الوردية بدأت الآن.' : `الوردية مفتوحة منذ ${up < 60 ? plural(up, ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة']) : plural(Math.floor(up / 60), ['ساعة', 'ساعتين', 'ساعات', 'ساعة'])}.`)}</p>
        {children && <div className="on-hero mt-4">{children}</div>}
      </div>
    </section>
  )
}

/** خطوات أول يوم؛ تختفي وحدها بعد أول تحصيل */
export function FirstSteps() {
  const db = useDB(), nav = useNavigate(), { role } = useCurrentUser()
  if (!canOpen(role, '/reception') || db.payments.length) return null
  const steps = [
    { t: 'سجّل أول مريض', b: 'الاسم والهاتف وتاريخ الميلاد', i: UserPlus, done: db.patients.length > 0, go: () => openDialog('patient', {}) },
    { t: 'احجز أول موعد', b: 'الأوقات المتاحة تظهر تلقائيًا', i: CalendarPlus, done: db.appointments.length > 0, go: () => openDialog('appointment', {}) },
    { t: 'راجع أسعار الخدمات', b: 'الأسعار الحالية أمثلة، عدّلها', i: Tags, done: db.activity.some((a) => a.link === '/services'), go: () => nav('/services') },
    { t: 'حصّل أول دفعة', b: 'تدخل درج الوردية مباشرة', i: Wallet, done: false, go: () => openDialog('invoice', {}) },
  ], cur = steps.findIndex((s) => !s.done)
  return (
    <section className="panel p-4 sm:p-5"><h2 className="mb-3 text-[17px] font-bold">ابدأ من هنا</h2>
      <ol className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">{steps.map((s, n) => <li key={s.t}><button type="button" onClick={s.go} className={cx('group flex h-full w-full items-center gap-3 rounded-2xl border-2 p-3 text-start transition duration-300 hover:-translate-y-0.5', s.done ? 'border-transparent bg-[#e2f6f3]' : n === cur ? 'border-teal bg-white' : 'border-line bg-white hover:border-[#a9bdd3]')}><span className={cx('grid size-11 shrink-0 place-items-center rounded-full transition-transform duration-300 group-hover:-rotate-8', s.done ? 'bg-teal text-white' : n === cur ? 'bg-[#ffe3de] text-[#a83a3f]' : 'bg-canvas text-soft')}>{s.done ? <Check size={20} /> : <s.i size={20} />}</span><span><b className="block">{s.t}</b><span className="text-[13px] text-soft">{s.b}</span></span></button></li>)}</ol>
    </section>
  )
}
