import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarPlus, Clock4, UserPlus } from 'lucide-react'
import type { Appointment, DB } from '../types'
import { Avatar, Badge, Button, DOT, Empty, Panel, RangePicker, Segmented, Stats, cx, prevRange, rangeText, useRange } from '../components/ui'
import { Bars, Ranked, SERIES, Trend } from '../components/charts'
import { DayHero, FirstSteps } from '../components/DayHero'
import { timeSpan } from '../components/shared'
import { useCurrentUser, useDB } from '../store/db'
import { openDialog } from '../dialogs/open'
import { canOpen } from '../nav'
import { byId, dentistFinance, inRange, indexBy, invoiceAmounts, invoicesInRange, ledger, lineNet, outstandingInvoices, shiftSummary, sum, txInRange, type Range } from '../lib/finance'
import { addDays, dayOf, fmtDate, fmtShort, fmtStamp, fmtTime, fmtWeekday, money, num, pct, plural, timeOf, toMin, today } from '../lib/format'
import { ACTIVITY, APPT, METHOD } from '../lib/status'

export const dailySeries = (db: DB, r: Range) => {
  const inv = new Map<string, number>(), col = new Map<string, number>(), exp = new Map<string, number>()
  const add = (m: Map<string, number>, d: string, v: number) => m.set(d, (m.get(d) ?? 0) + v)
  for (const i of invoicesInRange(db, r)) add(inv, i.date, invoiceAmounts(i).total)
  for (const t of txInRange(db, r)) { const d = dayOf(t.at); if (t.category === 'invoice') add(col, d, t.amount); if (t.category === 'refund') add(col, d, -t.amount); if (t.category === 'expense') add(exp, d, t.amount) }
  const out: { day: string; name: string; full: string; sales: number; collected: number; expenses: number }[] = []
  for (let d = r.from; d <= r.to; d = addDays(d, 1)) out.push({ day: d, name: fmtShort(d), full: `${fmtWeekday(d)} ${fmtDate(d)}`, sales: inv.get(d) ?? 0, collected: col.get(d) ?? 0, expenses: exp.get(d) ?? 0 })
  return out
}
const delta = (now: number, before: number, r: Range) => before > 0 && now === before ? `مثل ${r.from === r.to ? 'اليوم السابق' : 'الفترة السابقة'}` : before > 0 ? `${now >= before ? 'أعلى' : 'أقل'} ${pct(Math.abs((now - before) / before) * 100)} من ${r.from === r.to ? 'اليوم السابق' : 'الفترة السابقة'}` : undefined

/** لوحة غرف اليوم: كل غرفة صف، وكل موعد كتلة بعرض مدته */
function RoomBoard() {
  const db = useDB(), T = today(), { hours, rooms } = db.settings
  const a0 = Math.floor(toMin(hours.from) / 60) * 60, a1 = Math.ceil(toMin(hours.to) / 60) * 60, span = a1 - a0
  const list = (indexBy(db.appointments, 'date').get(T) ?? []).filter((a) => a.status !== 'cancelled')
  const n = new Date(), nowMin = n.getHours() * 60 + n.getMinutes(), pos = (m: number) => `${((m - a0) / span) * 100}%`
  const ticks = Array.from({ length: Math.floor(span / 120) + 1 }, (_, i) => a0 + i * 120)
  return (
    <Panel title="غرف العلاج اليوم" action={<Link to="/appointments" className="text-[13.5px] font-medium text-brand hover:underline">جدول المواعيد</Link>} flush>
      <div className="scroller px-4 pb-4"><div className="min-w-[760px]">
        <div className="relative ms-44 h-6 text-[12px] text-faint">{ticks.map((t) => <span key={t} className="tnum absolute translate-x-1/2 whitespace-nowrap last:translate-x-full" style={{ insetInlineStart: pos(t) }}>{fmtTime(`${Math.floor(t / 60)}:00`)}</span>)}</div>
        {rooms.map((r) => {
          const mine = list.filter((a) => a.roomId === r.id).sort((a, b) => a.start.localeCompare(b.start)), cur = mine.find((a) => a.status === 'in_session'), next = mine.find((a) => ['waiting', 'arrived', 'confirmed'].includes(a.status))
          return (
            <div key={r.id} className="flex items-center border-t py-1.5">
              <div className="w-44 shrink-0 pe-3"><b className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: cur ? DOT.teal : '#c3cfdb' }} />{r.name}</b><span className="block truncate text-[12.5px] text-soft">{cur ? `مشغولة: ${byId(db.employees, cur.dentistId)?.name}` : next ? `متاحة، التالي ${fmtTime(next.start)}` : 'متاحة'}</span></div>
              <div className="relative h-12 flex-1 rounded-lg bg-canvas">
                {ticks.slice(1, -1).map((t) => <span key={t} className="absolute inset-y-0 w-px bg-white" style={{ insetInlineStart: pos(t) }} />)}
                {mine.map((a) => { const p = byId(db.patients, a.patientId); return <button type="button" key={a.id} title={`${p?.name}، ${timeSpan(a)}، ${APPT[a.status].label}`} onClick={() => openDialog('appointmentView', { id: a.id })} className={cx('grow-x absolute inset-y-1 overflow-hidden rounded-md border border-white px-1.5 text-start text-[12px] leading-tight transition-[filter] hover:brightness-95', a.status === 'in_session' ? 'bg-[#0b7f79] font-semibold text-white' : a.status === 'completed' ? 'bg-[#cfdceb] text-[#2f4a69]' : a.status === 'no_show' ? 'bg-[#f7dbd8] text-[#8b1d14]' : a.status === 'confirmed' ? 'bg-[#dcebfa] text-[#17508c]' : 'bg-[#fbe3b7] text-[#744404]')} style={{ insetInlineStart: pos(Math.max(a0, toMin(a.start))), width: `${(Math.min(a.duration, a1 - toMin(a.start)) / span) * 100}%` }}><span className="line-clamp-2">{p?.name.split(' ')[0]} {p?.name.split(' ').at(-1)}</span></button> })}
                {nowMin > a0 && nowMin < a1 && <span className="absolute -inset-y-1.5 w-0.5 bg-[#d0342c]" style={{ insetInlineStart: pos(nowMin) }} title="الآن" />}
              </div>
            </div>
          )
        })}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t pt-2 text-[12.5px] text-soft">{[['#0b7f79', 'داخل الجلسة'], ['#fbe3b7', 'وصل أو ينتظر'], ['#dcebfa', 'مؤكد'], ['#cfdceb', 'مكتمل'], ['#f7dbd8', 'لم يحضر']].map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><span className="size-3 rounded" style={{ background: c }} />{l}</span>)}</div>
      </div></div>
    </Panel>
  )
}

export default function Dashboard() {
  const db = useDB(), nav = useNavigate(), user = useCurrentUser(), st = useRange('today'), r = st.range, T = today()
  const [days, setDays] = useState<'7' | '30'>('7')
  const fin = canOpen(user.role, '/billing')
  const m = useMemo(() => {
    const calc = (x: Range) => { const inv = invoicesInRange(db, x), l = ledger(txInRange(db, x)), ap = db.appointments.filter((a) => inRange(a.date, x)); return { inv, l, ap, sales: sum(inv, (i) => invoiceAmounts(i).total), patients: new Set(ap.filter((a) => ['arrived', 'waiting', 'in_session', 'completed'].includes(a.status)).map((a) => a.patientId)).size, fresh: db.patients.filter((p) => inRange(p.registeredAt, x)).length } }
    const cur = calc(r), old = calc(prevRange(r)), due = outstandingInvoices(db)
    const services = new Map<string, { n: number; v: number }>()
    for (const i of cur.inv) for (const l of i.items) { const s = services.get(l.name) ?? { n: 0, v: 0 }; services.set(l.name, { n: s.n + l.qty, v: s.v + lineNet(l) }) }
    return { cur, old, due: sum(due, (x) => x.t.remaining), dueN: due.length, services: [...services].sort((a, b) => b[1].n - a[1].n).slice(0, 6) }
  }, [db, r])
  const n = new Date(), nowHM = n.getHours() * 60 + n.getMinutes()
  const upcoming = useMemo(() => db.appointments.filter((a) => (a.status === 'confirmed' || a.status === 'arrived' || a.status === 'waiting') && (a.date > T || (a.date === T && (a.status !== 'confirmed' || toMin(a.start) + a.duration > nowHM)))).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)), [db.appointments, T])
  const series = useMemo(() => dailySeries(db, { from: addDays(T, days === '7' ? -6 : -29), to: T }), [db, days, T])
  const dentists = useMemo(() => db.employees.filter((e) => e.role === 'dentist').map((d) => ({ d, done: m.cur.ap.filter((a) => a.dentistId === d.id && a.status === 'completed').length, ...dentistFinance(db, d.id, r) })).sort((a, b) => b.billed - a.billed), [db, m, r])
  const shift = db.shifts.filter((s) => s.status === 'open').at(-1), last = db.shifts.filter((s) => s.status === 'closed').at(-1)
  const isT = st.preset === 'today'
  const line = (a: Appointment) => { const p = byId(db.patients, a.patientId); return <li key={a.id}><button type="button" onClick={() => openDialog('appointmentView', { id: a.id })} className="flex w-full items-center gap-3 px-4 py-2.5 text-start hover:bg-tint"><Avatar name={p?.name ?? ''} size={36} /><span className="min-w-0 flex-1"><b className="block truncate font-medium">{p?.name}</b><span className="block truncate text-[13px] text-soft">{byId(db.employees, a.dentistId)?.name}، {a.type}</span></span><span className="tnum text-end text-[13px]"><b className="block">{fmtTime(a.start)}</b><span className="text-soft">{a.date === T ? <Badge meta={APPT[a.status]} /> : fmtShort(a.date)}</span></span></button></li> }
  return (
    <div className="space-y-4">
      <DayHero><RangePicker state={st} /></DayHero>
      <FirstSteps />
      <Stats items={[
        ...(fin ? [{ label: isT ? 'إيرادات اليوم' : 'الإيرادات', value: money(m.cur.sales), note: delta(m.cur.sales, m.old.sales, r) ?? 'فواتير صادرة', tone: 'blue' as const, onClick: () => nav('/billing') }, { label: 'مدفوعات مستلمة', value: money(m.cur.l.netCollections), note: m.cur.l.refunds ? `بعد استرداد ${money(m.cur.l.refunds)}` : `نقدي ${money(m.cur.l.methods.cash)}`, tone: 'teal' as const, onClick: () => nav('/billing?tab=payments') }] : []),
        { label: isT ? 'مرضى اليوم' : 'المرضى', value: num(m.cur.patients), note: `من ${plural(m.cur.ap.filter((a) => a.status !== 'cancelled').length, ['موعد واحد', 'موعدين', 'مواعيد', 'موعدًا'])}`, onClick: () => nav('/appointments') },
        { label: 'مرضى جدد', value: num(m.cur.fresh), note: delta(m.cur.fresh, m.old.fresh, r) ?? rangeText(r), onClick: () => nav('/patients') },
        { label: 'مواعيد قادمة', value: num(upcoming.length), note: `منها ${num(upcoming.filter((a) => a.date === T).length)} اليوم`, onClick: () => nav('/appointments') },
        ...(fin ? [{ label: 'مبالغ مستحقة', value: money(m.due), note: `على ${plural(m.dueN, ['فاتورة واحدة', 'فاتورتين', 'فواتير', 'فاتورة'])}`, tone: 'amber' as const, onClick: () => nav('/billing?status=due') }, { label: isT ? 'مصروفات اليوم' : 'المصروفات', value: money(m.cur.l.expenses), note: `صافي التحصيل ${money(m.cur.l.net)}`, tone: 'red' as const, onClick: canOpen(user.role, '/accounting') ? () => nav('/accounting?tab=expenses') : undefined },
          { label: 'الوردية', value: shift ? 'مفتوحة' : 'لا توجد وردية', note: shift ? `${shift.number}\u200F، المتوقع ${money(shiftSummary(db, shift).expected)}` : 'افتح وردية لتحصيل النقدي', tone: (shift ? 'teal' : 'gray') as 'teal' | 'gray', onClick: () => (shift ? nav(`/shifts/${shift.id}`) : openDialog('openShift', {})) }] : []),
      ]} />
      <RoomBoard />
      {fin && <div className="grid items-start gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title={`الإيرادات والتحصيل، آخر ${days === '7' ? '7 أيام' : '30 يومًا'}`} action={<Segmented label="المدة" value={days} onChange={setDays} options={[['7', '7 أيام'], ['30', '30 يومًا']]} />}>
          {days === '7' ? <Bars label="الإيرادات والتحصيل اليومي" data={series} series={[{ key: 'sales', label: 'إيرادات', color: SERIES.blue }, { key: 'collected', label: 'تحصيل', color: SERIES.teal }]} /> : <Trend label="الإيرادات والتحصيل اليومي" data={series} series={[{ key: 'sales', label: 'إيرادات', color: SERIES.blue }, { key: 'collected', label: 'تحصيل', color: SERIES.teal }]} />}
          <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 border-t pt-3 text-[14px]"><span className="text-soft">إجمالي الإيرادات <b className="text-ink">{money(sum(series, (s) => s.sales))}</b></span><span className="text-soft">إجمالي التحصيل <b className="text-ink">{money(sum(series, (s) => s.collected))}</b></span></div>
        </Panel>
        <Panel title="حالة الورديات" action={<Link to="/shifts" className="text-[13.5px] font-medium text-brand hover:underline">كل الورديات</Link>}>
          {shift ? (() => { const s = shiftSummary(db, shift); return <div><p className="text-soft">{shift.register}، {byId(db.employees, shift.employeeId)?.name}</p><p className="mt-1 text-[26px] font-bold">{money(s.expected)}</p><p className="text-[13px] text-soft">نقدية متوقعة في الدرج منذ {fmtTime(timeOf(shift.openedAt))}</p><ul className="mt-3 space-y-1.5 border-t pt-3">{(['cash', 'card', 'wallet', 'bank'] as const).map((k) => <li key={k} className="flex justify-between"><span className="text-soft">{METHOD[k]}</span><b className="tnum">{money(s.methods[k])}</b></li>)}</ul><Button className="mt-4 w-full" variant="outline" onClick={() => nav(`/shifts/${shift.id}`)}>متابعة الوردية</Button></div> })() : <Empty icon={Clock4} title="لا توجد وردية مفتوحة" body={last ? `آخر وردية ${last.number} أُغلقت ${fmtStamp(last.closedAt)}` : undefined} action={<Button onClick={() => openDialog('openShift', {})}>فتح وردية</Button>} />}
        </Panel>
      </div>}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="أداء الأطباء" action={<span className="text-[13px] text-soft">{rangeText(r)}</span>}>
          <Ranked color={SERIES.blue} format={fin ? money : (v) => plural(v, ['جلسة', 'جلستان', 'جلسات', 'جلسة'])} empty="لا توجد جلسات مكتملة في هذه الفترة" rows={dentists.map((x) => ({ id: x.d.id, label: x.d.name, value: fin ? x.billed : x.done, note: fin ? plural(x.done, ['جلسة واحدة', 'جلستان', 'جلسات', 'جلسة']) : undefined, onClick: canOpen(user.role, '/staff') ? () => nav(`/staff/${x.d.id}`) : undefined }))} />
        </Panel>
        <Panel title="أكثر الخدمات طلبًا" action={<span className="text-[13px] text-soft">{rangeText(r)}</span>}>
          <Ranked color={SERIES.teal} format={(v) => plural(v, ['مرة واحدة', 'مرتان', 'مرات', 'مرة'])} rows={m.services.map(([name, s]) => ({ id: name, label: name, value: s.n, note: fin ? money(s.v) : undefined }))} />
        </Panel>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel flush title="المواعيد القادمة" action={<Button size="sm" variant="ghost" icon={CalendarPlus} onClick={() => openDialog('appointment', {})}>موعد</Button>}>{upcoming.length ? <ul className="divide-y border-t">{upcoming.slice(0, 6).map(line)}</ul> : <Empty title="لا توجد مواعيد قادمة" action={<Button onClick={() => openDialog('appointment', {})}>حجز موعد</Button>} />}</Panel>
        {fin && <Panel flush title="أحدث المدفوعات" action={<Link to="/billing?tab=payments" className="text-[13.5px] font-medium text-brand hover:underline">الكل</Link>}>{!db.payments.length && <Empty title="لا توجد مدفوعات بعد" />}<ul className="divide-y border-t">{db.payments.slice(-6).reverse().map((p) => <li key={p.id}><Link to={`/billing/${p.invoiceId}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-tint"><Avatar name={byId(db.patients, p.patientId)?.name ?? ''} size={36} /><span className="min-w-0 flex-1"><b className="block truncate font-medium">{byId(db.patients, p.patientId)?.name}</b><span className="block text-[13px] text-soft">{METHOD[p.method]}، {fmtTime(timeOf(p.at))}</span></span><b className={cx('tnum', p.kind === 'refund' && 'text-[#a32016]')}>{money(p.kind === 'refund' ? -p.amount : p.amount)}</b></Link></li>)}</ul></Panel>}
        <Panel flush title="آخر النشاطات" action={canOpen(user.role, '/reception') && <Button size="sm" variant="ghost" icon={UserPlus} onClick={() => openDialog('patient', {})}>مريض</Button>}><ul className="divide-y border-t">{db.activity.slice(-7).reverse().map((l) => { const row = <><span className="block">{l.text}</span><span className="text-[12.5px] text-faint">{ACTIVITY[l.type]}، {byId(db.employees, l.employeeId)?.name}، {fmtTime(timeOf(l.at))}</span></>; return <li key={l.id}>{l.link && canOpen(user.role, l.link.split('?')[0]) ? <Link to={l.link} className="block px-4 py-2 hover:bg-tint">{row}</Link> : <div className="px-4 py-2">{row}</div>}</li> })}</ul></Panel>
      </div>
    </div>
  )
}
