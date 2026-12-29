import { useMemo, useState } from 'react'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Appointment, AppointmentStatus, ID } from '../types'
import { Button, DataTable, DOT, Empty, FilterBar, IconButton, PageHeader, SearchInput, Segmented, Select, cx } from '../components/ui'
import { apptColumns, timeSpan } from '../components/shared'
import { DentistSelect } from '../dialogs/people'
import { useCurrentUser, useDB } from '../store/db'
import { openDialog } from '../dialogs/open'
import { byId, indexBy } from '../lib/finance'
import { addDays, addMonths, fmtDate, fmtMonth, fmtShort, fmtTime, fmtWeekday, fromMin, matches, num, parseDay, plural, startOfWeek, toMin, today } from '../lib/format'
import { APPT, WEEKDAYS } from '../lib/status'

type View = 'day' | 'week' | 'month' | 'list'
const FILL: Record<AppointmentStatus, string> = {
  confirmed: 'bg-[#dcebfa] text-[#123f70]', arrived: 'bg-[#ece4fb] text-[#472a80]', waiting: 'bg-[#fdeccb] text-[#6d4004]', in_session: 'bg-[#0b7f79] text-white',
  completed: 'bg-[#e3f2e7] text-[#1c5630]', cancelled: 'bg-[#eef1f5] text-[#5d6d80] line-through', no_show: 'bg-[#fae1de] text-[#8b1d14]',
}
const PX = 1.25 // بكسل لكل دقيقة

/** توزيع المواعيد المتداخلة جنبًا إلى جنب */
function lanes(list: Appointment[]) {
  const out: { a: Appointment; lane: number; of: number }[] = []
  let group: { a: Appointment; lane: number }[] = [], ends: number[] = []
  const flush = () => { for (const g of group) out.push({ ...g, of: ends.length }); group = []; ends = [] }
  for (const a of [...list].sort((x, y) => x.start.localeCompare(y.start))) {
    const s = toMin(a.start)
    if (ends.length && ends.every((e) => e <= s)) flush()
    let lane = ends.findIndex((e) => e <= s)
    if (lane < 0) lane = ends.length
    ends[lane] = s + a.duration
    group.push({ a, lane })
  }
  flush()
  return out
}
function TimeGrid({ cols, minCol }: { cols: { id: string; head: React.ReactNode; date: string; list: Appointment[]; init: { dentistId?: ID; roomId?: ID }; off?: boolean }[]; minCol: number }) {
  const db = useDB(), { hours } = db.settings
  const all = cols.flatMap((c) => c.list)
  const from = Math.floor(Math.min(toMin(hours.from), ...all.map((a) => toMin(a.start))) / 60) * 60, to = Math.min(1440, Math.ceil(Math.max(toMin(hours.to), ...all.map((a) => toMin(a.start) + a.duration)) / 60) * 60)
  const hrs = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60), n = new Date(), now = n.getHours() * 60 + n.getMinutes()
  return (
    <div className="scroller max-h-[74dvh] overflow-y-auto border-t"><div className="relative flex" style={{ minWidth: 64 + cols.length * minCol }}>
      <div className="sticky start-0 z-10 w-16 shrink-0 border-e bg-white"><div className="sticky top-0 z-10 h-14 border-b bg-white" />{hrs.map((h) => <div key={h} className="tnum relative text-[12px] text-faint" style={{ height: 60 * PX }}><span className="absolute -top-2.5 end-2 bg-white px-0.5">{h > from && fmtTime(fromMin(h))}</span></div>)}</div>
      {cols.map((c) => (
        <div key={c.id} className="min-w-0 flex-1 border-e last:border-e-0" style={{ minWidth: minCol }}>
          <div className="sticky top-0 z-[5] flex h-14 flex-col justify-center border-b bg-white px-2 text-center leading-tight">{c.head}</div>
          <div className={cx('relative', c.off && 'bg-[repeating-linear-gradient(45deg,#f3f6fa_0_8px,#fff_8px_16px)]')} style={{ height: (to - from) * PX }}>
            {hrs.map((h) => [0, 30].map((m) => <button type="button" key={h + m} aria-label={`حجز ${fmtDate(c.date)} ${fmtTime(fromMin(h + m))}`} tabIndex={-1} onClick={() => openDialog('appointment', { ...c.init, date: c.date < today() ? today() : c.date, start: fromMin(h + m) })} className={cx('absolute inset-x-0 border-b hover:bg-brand-tint', m === 0 && 'border-dashed')} style={{ top: (h + m - from) * PX, height: 30 * PX }} />))}
            {lanes(c.list).map(({ a, lane, of }) => { const p = byId(db.patients, a.patientId), h = a.duration * PX - 2; return (
              <button type="button" key={a.id} onClick={() => openDialog('appointmentView', { id: a.id })} title={`${p?.name}، ${timeSpan(a)}، ${APPT[a.status].label}`} className={cx('absolute overflow-hidden rounded-lg border border-white px-1.5 py-1 text-start text-[12.5px] leading-tight shadow-sm transition-[filter] hover:z-[4] hover:brightness-95', FILL[a.status])} style={{ top: (toMin(a.start) - from) * PX + 1, height: h, insetInlineStart: `${(lane / of) * 100}%`, width: `${100 / of}%` }}>
                <b className="block truncate font-semibold">{p?.name}</b><span className="tnum block truncate opacity-85">{fmtTime(a.start)}{h > 48 && `، ${a.type}`}</span></button>) })}
            {c.date === today() && now >= from && now <= to && <span className="pointer-events-none absolute inset-x-0 z-[3] h-0.5 bg-[#d0342c]" style={{ top: (now - from) * PX }} />}
          </div>
        </div>
      ))}
    </div></div>
  )
}

export default function Appointments() {
  const db = useDB(), user = useCurrentUser(), T = today()
  const [view, setView] = useState<View>(() => (innerWidth < 768 ? 'list' : 'day')), [day, setDay] = useState(T), [by, setBy] = useState<'dentist' | 'room'>('dentist')
  const [dentist, setDentist] = useState<ID>(user.role === 'dentist' ? user.id : ''), [room, setRoom] = useState(''), [status, setStatus] = useState(''), [q, setQ] = useState(''), [scope, setScope] = useState<'day' | 'upcoming' | 'past' | 'all'>(() => (innerWidth < 768 ? 'day' : 'upcoming'))
  const list = useMemo(() => db.appointments.filter((a) => (!dentist || a.dentistId === dentist) && (!room || a.roomId === room) && (!status || a.status === status) && (!q.trim() || matches(q, byId(db.patients, a.patientId)?.name, byId(db.patients, a.patientId)?.phone, a.number))), [db.appointments, db.patients, dentist, room, status, q])
  const byDay = indexBy(list, 'date'), wd = parseDay(day).getDay(), closed = db.settings.hours.closedDays
  const step = (n: number) => setDay(view === 'month' ? addMonths(day, n) : addDays(day, view === 'week' ? 7 * n : n))
  const wk = startOfWeek(day), m0 = `${day.slice(0, 7)}-01`, title = view === 'month' ? fmtMonth(day) : view === 'week' ? `${fmtShort(wk)} – ${fmtDate(addDays(wk, 6))}` : `${fmtWeekday(day)} ${fmtDate(day)}`
  const dayList = byDay.get(day) ?? []
  const dentists = db.employees.filter((e) => e.role === 'dentist' && (!dentist || e.id === dentist) && ((e.active && e.schedule.days.includes(wd)) || dayList.some((a) => a.dentistId === e.id)))
  const rows = scope === 'day' ? dayList : scope === 'upcoming' ? list.filter((a) => a.date >= T && !['completed', 'cancelled', 'no_show'].includes(a.status)) : scope === 'past' ? list.filter((a) => a.date < T) : list
  const nav = view !== 'list' || scope === 'day'
  return (
    <>
      <PageHeader title="المواعيد" sub={`${plural(db.appointments.filter((a) => a.date === T && a.status !== 'cancelled').length, ['موعد واحد', 'موعدان', 'مواعيد', 'موعدًا'])} اليوم`}><Segmented label="طريقة العرض" value={view} onChange={setView} options={[['day', 'يوم'], ['week', 'أسبوع'], ['month', 'شهر'], ['list', 'قائمة']]} /><Button icon={CalendarPlus} onClick={() => openDialog('appointment', { date: day < T ? T : day, dentistId: dentist || undefined })}>حجز موعد</Button></PageHeader>
      <div className="panel overflow-hidden">
        <FilterBar><SearchInput className="w-full sm:w-56" value={q} onChange={setQ} placeholder="اسم المريض أو هاتفه" /><span className="[&>select]:w-auto max-sm:flex-1 max-sm:[&>select]:w-full"><DentistSelect all="كل الأطباء" value={dentist} onChange={setDentist} /></span>
          <Select aria-label="الغرفة" placeholder="كل الغرف" value={room} onChange={(e) => setRoom(e.target.value)} options={db.settings.rooms.map((r) => [r.id, r.name] as const)} /><Select aria-label="الحالة" placeholder="كل الحالات" value={status} onChange={(e) => setStatus(e.target.value)} options={(Object.keys(APPT) as AppointmentStatus[]).map((s) => [s, APPT[s].label] as const)} />
          {view === 'day' && <Segmented label="الأعمدة" value={by} onChange={setBy} options={[['dentist', 'بالطبيب'], ['room', 'بالغرفة']]} />}{view === 'list' && <Segmented label="النطاق" value={scope} onChange={setScope} options={[['day', 'اليوم المحدد'], ['upcoming', 'القادمة'], ['past', 'السابقة'], ['all', 'الكل']]} />}</FilterBar>
        {nav && <div className="flex flex-wrap items-center gap-2 border-t px-3 py-2"><IconButton icon={ChevronRight} label="السابق" onClick={() => step(-1)} /><IconButton icon={ChevronLeft} label="التالي" onClick={() => step(1)} /><Button size="sm" variant="outline" disabled={day === T} onClick={() => setDay(T)}>اليوم</Button><h2 className="ms-1 text-[16px] font-semibold">{title}</h2><input type="date" aria-label="انتقل إلى تاريخ" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="control ms-auto w-auto" /></div>}
        {view === 'day' && (by === 'dentist' ? (dentists.length ? <TimeGrid minCol={128} cols={dentists.map((d) => ({ id: d.id, date: day, init: { dentistId: d.id }, off: closed.includes(wd) || !d.schedule.days.includes(wd), list: dayList.filter((a) => a.dentistId === d.id), head: <><b className="truncate text-[13.5px]">{d.name}</b><span className="tnum truncate text-[12px] text-faint">{fmtTime(d.schedule.from)} – {fmtTime(d.schedule.to)}</span></> }))} /> : <Empty title="لا يوجد أطباء متاحون في هذا اليوم" />)
          : <TimeGrid minCol={140} cols={db.settings.rooms.filter((r) => !room || r.id === room).map((r) => ({ id: r.id, date: day, init: { roomId: r.id }, off: closed.includes(wd), list: dayList.filter((a) => a.roomId === r.id), head: <><b className="text-[13.5px]">{r.name}</b><span className="tnum text-[12px] text-faint">{num(dayList.filter((a) => a.roomId === r.id && a.status !== 'cancelled').length)} مواعيد</span></> }))} />)}
        {view === 'week' && <TimeGrid minCol={128} cols={Array.from({ length: 7 }, (_, i) => addDays(wk, i)).map((d) => ({ id: d, date: d, init: { dentistId: dentist || undefined }, off: closed.includes(parseDay(d).getDay()), list: byDay.get(d) ?? [], head: <button type="button" onClick={() => { setDay(d); setView('day') }} className={cx('rounded-lg py-1 hover:bg-canvas', d === T && 'bg-navy text-white hover:bg-navy')}><b className="block text-[13.5px]">{fmtWeekday(d)}</b><span className="block text-[12px] opacity-75">{fmtShort(d)}</span></button> }))} />}
        {view === 'month' && (() => { const s = startOfWeek(m0); return <div className="grid grid-cols-7 border-t">{[6, 0, 1, 2, 3, 4, 5].map((w) => <div key={w} className="truncate border-b bg-tint px-1 py-2 text-center text-[12.5px] text-soft">{WEEKDAYS[w]}</div>)}{Array.from({ length: 42 }, (_, i) => addDays(s, i)).map((d) => { const l = (byDay.get(d) ?? []).filter((a) => a.status !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start)), other = d.slice(0, 7) !== day.slice(0, 7); return (
          <button type="button" key={d} onClick={() => { setDay(d); setView(innerWidth < 768 ? 'list' : 'day'); setScope('day') }} className={cx('min-h-18 border-e border-b p-1 text-start align-top hover:bg-tint md:min-h-28', other && 'bg-tint text-faint')}>
            <span className={cx('tnum inline-grid size-6.5 place-items-center rounded-full text-[13px] font-semibold', d === T && 'bg-navy text-white')}>{Number(d.slice(8))}</span>
            <span className="mt-1 hidden space-y-0.5 md:block">{l.slice(0, 3).map((a) => <span key={a.id} className="flex items-center gap-1 text-[12px]"><span className="size-1.5 shrink-0 rounded-full" style={{ background: DOT[APPT[a.status].tone] }} /><span className="truncate">{fmtTime(a.start)} {byId(db.patients, a.patientId)?.name}</span></span>)}{l.length > 3 && <span className="block text-[12px] font-medium text-brand">و{num(l.length - 3)} أخرى</span>}</span>{!!l.length && <span className="tnum mt-1 block rounded bg-brand-tint text-center text-[12px] font-semibold text-brand md:hidden">{l.length}</span>}
          </button>) })}</div> })()}
        {view === 'list' && <DataTable key={scope} rows={rows} columns={apptColumns()} sort={['when', scope === 'past' ? 'desc' : 'asc']} onRow={(a) => openDialog('appointmentView', { id: a.id })} empty={<Empty title="لا توجد مواعيد مطابقة" action={<Button icon={CalendarPlus} onClick={() => openDialog('appointment', { date: day < T ? T : day })}>حجز موعد</Button>} />} />}
        {view !== 'list' && <div className="flex flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2.5 text-[12.5px] text-soft">{(Object.keys(APPT) as AppointmentStatus[]).map((s) => <span key={s} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: DOT[APPT[s].tone] }} />{APPT[s].label}</span>)}</div>}
      </div>
    </>
  )
}
