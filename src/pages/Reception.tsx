import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Armchair, CalendarPlus, CheckCircle2, Clock, DoorOpen, Footprints, MessageSquareText, Receipt, Stethoscope, UserPlus } from 'lucide-react'
import type { Appointment, ID } from '../types'
import { Avatar, Badge, Button, Empty, PageHeader, Panel, Select, Segmented, Stats, cx, SearchInput } from '../components/ui'
import { DentistSelect } from '../dialogs/people'
import { useDB } from '../store/db'
import { run } from '../store/ui'
import { patchAppointment, setAppointmentStatus, startSession } from '../services/appointments'
import { openDialog } from '../dialogs/open'
import { byId, indexBy, invoiceTotals, patientBalance } from '../lib/finance'
import { fmtDate, fmtTime, fmtWeekday, matches, money, num, plural, today, toMin } from '../lib/format'
import { APPT, PATIENT } from '../lib/status'
import { patientStatus } from '../services/patients'

type Col = 'coming' | 'waiting' | 'inside' | 'done'
const colOf = (a: Appointment): Col => (a.status === 'confirmed' ? 'coming' : a.status === 'arrived' || a.status === 'waiting' ? 'waiting' : a.status === 'in_session' ? 'inside' : 'done')

export default function Reception() {
  const db = useDB(), nav = useNavigate(), T = today()
  const [q, setQ] = useState(''), [dentist, setDentist] = useState<ID>(''), [col, setCol] = useState<Col>('waiting'), [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t) }, [])
  const list = useMemo(() => (indexBy(db.appointments, 'date').get(T) ?? []).filter((a) => !dentist || a.dentistId === dentist).slice().sort((a, b) => a.start.localeCompare(b.start)), [db.appointments, T, dentist])
  const groups: Record<Col, Appointment[]> = { coming: [], waiting: [], inside: [], done: [] }
  for (const a of list) groups[colOf(a)].push(a)
  groups.waiting.sort((a, b) => (a.arrivedAt ?? '').localeCompare(b.arrivedAt ?? ''))
  const found = q.trim() ? db.patients.filter((p) => matches(q, p.name, p.phone, p.phone2, p.number)).slice(0, 6) : []
  const n = new Date(), nowMin = n.getHours() * 60 + n.getMinutes()
  const wait = (a: Appointment) => (a.arrivedAt ? Math.max(0, Math.round((Date.now() - Date.parse(a.arrivedAt)) / 6e4)) : 0)

  const Card = ({ a }: { a: Appointment }) => {
    const p = byId(db.patients, a.patientId), late = a.status === 'confirmed' && nowMin > toMin(a.start) + 10 && nowMin < 23 * 60, w = wait(a), inv = db.invoices.find((i) => i.appointmentId === a.id && !i.cancelled), due = inv ? invoiceTotals(db, inv).remaining : 0
    const go = (s: Appointment['status']) => run(() => setAppointmentStatus(a.id, s), `${p?.name}: ${APPT[s].label}`)
    return (
      <li className="rounded-xl border bg-white p-3">
        <button type="button" onClick={() => openDialog('appointmentView', { id: a.id })} className="flex w-full items-start gap-2.5 text-start">
          <Avatar name={p?.name ?? ''} size={38} /><span className="min-w-0 flex-1"><b className="block truncate font-semibold hover:text-brand">{p?.name}</b><span className="block truncate text-[13px] text-soft">{byId(db.employees, a.dentistId)?.name}</span></span><span className="tnum text-[13px] font-medium">{fmtTime(a.start)}</span>
        </button>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12.5px] text-soft">
          {a.status !== 'confirmed' && <Badge meta={APPT[a.status]} />}{a.walkIn && <span className="rounded-full bg-canvas px-2 py-0.5">بدون موعد</span>}<span>{a.type}</span>
          {late && <span className="font-medium text-[#a32016]">متأخر عن موعده</span>}
          {colOf(a) === 'waiting' && <span className={cx('flex items-center gap-1', w > 30 && 'font-semibold text-[#a32016]')}><Clock size={13} />ينتظر منذ {plural(w, ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة'])}</span>}
          {!!p?.allergies.length && <span className="font-medium text-[#a32016]">حساسية: {p.allergies.join('، ')}</span>}
        </div>
        {colOf(a) !== 'done' && <Select aria-label="الغرفة" className="mt-2 min-h-9 py-1 text-[13.5px]" value={a.roomId} onChange={(e) => patchAppointment(a.id, { roomId: e.target.value })} options={db.settings.rooms.map((r) => [r.id, r.name] as const)} />}
        {a.receptionNotes && <p className="mt-2 flex gap-1.5 text-[13px] text-soft"><MessageSquareText size={14} className="mt-1 shrink-0" />{a.receptionNotes}</p>}
        <div className="mt-2.5 flex gap-2">
          {a.status === 'confirmed' && <><Button size="sm" className="flex-1" icon={CheckCircle2} onClick={() => go('arrived')}>تسجيل الوصول</Button><Button size="sm" variant="outline" onClick={() => go('no_show')}>لم يحضر</Button></>}
          {a.status === 'arrived' && <Button size="sm" variant="outline" icon={Armchair} onClick={() => go('waiting')}>إلى الانتظار</Button>}
          {colOf(a) === 'waiting' && <Button size="sm" variant="teal" className="flex-1" icon={DoorOpen} onClick={() => run(() => startSession(a.id), `${p?.name} دخل للطبيب`)}>إدخال للطبيب</Button>}
          {a.status === 'in_session' && <><Button size="sm" variant="teal" className="flex-1" icon={Stethoscope} onClick={() => run(() => nav(`/clinical/${startSession(a.id)}`))}>ملف الزيارة</Button><Button size="sm" variant="outline" onClick={() => go('completed')}>إنهاء</Button></>}
          {a.status === 'completed' && (inv ? due > 0 ? <Button size="sm" className="flex-1" icon={Receipt} onClick={() => openDialog('payment', { invoiceId: inv.id })}>تحصيل {money(due)}</Button> : <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#1d6636]"><CheckCircle2 size={15} />تم السداد</span> : <Button size="sm" variant="outline" className="flex-1" icon={Receipt} onClick={() => openDialog('invoice', { patientId: a.patientId, dentistId: a.dentistId, appointmentId: a.id })}>إصدار فاتورة</Button>)}
        </div>
      </li>
    )
  }
  const COLS: [Col, string, string][] = [['coming', 'مواعيد اليوم', 'لا توجد مواعيد متبقية اليوم'], ['waiting', 'في الانتظار', 'لا أحد ينتظر الآن'], ['inside', 'عند الأطباء', 'لا توجد جلسات جارية'], ['done', 'انتهت', 'لم تنتهِ أي زيارة بعد']]
  return (
    <div className="space-y-4">
      <PageHeader title="الاستقبال" sub={`${fmtWeekday(T)} ${fmtDate(T)}`}><Button variant="outline" icon={UserPlus} onClick={() => openDialog('patient', {})}>مريض جديد</Button><Button variant="outline" icon={CalendarPlus} onClick={() => openDialog('appointment', {})}>حجز موعد</Button><Button icon={Footprints} onClick={() => openDialog('walkIn', {})}>حضور بدون موعد</Button></PageHeader>
      <Panel>
        <div className="flex flex-wrap gap-2"><SearchInput className="min-w-60 flex-1" value={q} onChange={setQ} placeholder="ابحث عن مريض بالاسم أو الهاتف أو رقم الملف" /><div className="w-52 max-sm:w-full"><DentistSelect all="كل الأطباء" value={dentist} onChange={setDentist} /></div></div>
        {q.trim() && <div className="mt-3 border-t">{found.length ? <ul className="divide-y">{found.map((p) => { const b = patientBalance(db, p.id).remaining; return <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5"><Avatar name={p.name} /><button type="button" onClick={() => nav(`/patients/${p.id}`)} className="min-w-44 flex-1 text-start hover:text-brand"><b className="block font-medium">{p.name}</b><span className="tnum text-[13px] text-soft">{p.number}&rlm;، {p.phone}</span></button><Badge meta={PATIENT[patientStatus(db, p.id)]} />{b > 0 && <span className="text-[13px] font-medium text-[#a32016]">مستحق {money(b)}</span>}<Button size="sm" variant="outline" onClick={() => openDialog('appointment', { patientId: p.id })}>حجز موعد</Button><Button size="sm" onClick={() => openDialog('walkIn', { patientId: p.id })}>تسجيل حضور الآن</Button></li> })}</ul> : <Empty icon={UserPlus} title="لا يوجد مريض بهذه البيانات" action={<Button onClick={() => openDialog('patient', { phone: /^\d+$/.test(q.trim()) ? q.trim() : undefined })}>تسجيل مريض جديد</Button>} />}</div>}
      </Panel>
      <Stats items={[{ label: 'إجمالي مواعيد اليوم', value: num(list.length) }, { label: 'في الانتظار الآن', value: num(groups.waiting.length), tone: 'amber', note: groups.waiting.length ? `أطول انتظار ${Math.max(...groups.waiting.map(wait))} دقيقة` : undefined }, { label: 'عند الأطباء', value: num(groups.inside.length), tone: 'teal', note: `من ${num(db.settings.rooms.length)} غرف` }, { label: 'زيارات مكتملة', value: num(groups.done.filter((a) => a.status === 'completed').length), tone: 'green', note: `لم يحضر ${num(groups.done.filter((a) => a.status === 'no_show').length)}` }]} />
      <div className="xl:hidden"><Segmented label="القائمة" value={col} onChange={setCol} options={COLS.map(([k, l]) => [k, `${l} (${groups[k].length})`] as const)} /></div>
      <div className="grid items-start gap-3 xl:grid-cols-4">{COLS.map(([k, l, e]) => <section key={k} aria-label={l} className={cx('rounded-2xl bg-[#e8eef5] p-2.5', k !== col && 'max-xl:hidden')}><h2 className="flex items-center justify-between px-1.5 pb-2 font-semibold">{l}<span className="tnum rounded-full bg-white px-2 text-[13px]">{groups[k].length}</span></h2>{groups[k].length ? <ul className="grid gap-2 md:max-xl:grid-cols-2 xl:max-h-[70dvh] xl:overflow-y-auto">{groups[k].map((a) => <Card key={a.id} a={a} />)}</ul> : <p className="px-2 py-8 text-center text-[13.5px] text-soft">{e}</p>}</section>)}</div>
    </div>
  )
}
