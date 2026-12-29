import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { HandCoins, Pencil, Trash2, UserPlus } from 'lucide-react'
import type { Employee } from '../types'
import { Avatar, Badge, Button, DataTable, Dl, Empty, FilterBar, IconButton, PageHeader, Panel, RangePicker, SearchInput, Select, Stats, useRange } from '../components/ui'
import { Bars, Ranked, SERIES } from '../components/charts'
import { apptColumns } from '../components/shared'
import { useCurrentUser, useDB } from '../store/db'
import { confirmDialog, run } from '../store/ui'
import { deleteEmployee } from '../services/system'
import { openDialog } from '../dialogs/open'
import { byId, dentistFinance, inRange, invoiceAmounts, invoicesInRange, lineNet, sum } from '../lib/finance'
import { addMonths, fmtMonth, fmtStamp, fmtTime, matches, money, num, pct, today } from '../lib/format'
import { COMMISSION_CATEGORY, ROLE, WEEKDAYS } from '../lib/status'

const scheduleText = (e: Employee) => `${[6, 0, 1, 2, 3, 4, 5].filter((d) => e.schedule.days.includes(d)).map((d) => WEEKDAYS[d]).join('، ')}`
export default function Staff() {
  const db = useDB(), nav = useNavigate(), user = useCurrentUser(), [q, setQ] = useState(''), [role, setRole] = useState(''), manage = ['manager', 'admin'].includes(user.role)
  const list = db.employees.filter((e) => (user.role !== 'dentist' || e.id === user.id) && matches(q, e.name, e.specialty, e.phone) && (!role || e.role === role)), dentists = list.filter((e) => e.role === 'dentist'), others = list.filter((e) => e.role !== 'dentist')
  const month = { from: addMonths(today(), 0), to: today() }
  return (
    <div className="space-y-4">
      <PageHeader title="الأطباء والموظفون" sub={`${num(db.employees.filter((e) => e.active).length)} على رأس العمل`}>{manage && <Button icon={UserPlus} onClick={() => openDialog('employee', {})}>إضافة موظف</Button>}</PageHeader>
      <div className="panel"><FilterBar><SearchInput className="w-full sm:w-72" value={q} onChange={setQ} placeholder="اسم أو تخصص أو هاتف" /><Select aria-label="الوظيفة" placeholder="كل الوظائف" value={role} onChange={(e) => setRole(e.target.value)} options={Object.entries(ROLE)} /></FilterBar></div>
      {!!dentists.length && <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{dentists.map((d) => { const f = dentistFinance(db, d.id, month), done = db.appointments.filter((a) => a.dentistId === d.id && a.status === 'completed' && inRange(a.date, month)).length; return (
        <li key={d.id}><Link to={`/staff/${d.id}`} className="panel block h-full p-4 transition-colors hover:border-[#a9bdd3]"><div className="flex items-center gap-3"><Avatar name={d.name} size={52} /><span className="min-w-0 flex-1"><b className="block truncate text-[16px]">{d.name}</b><span className="text-soft">{d.specialty}</span></span>{!d.active && <Badge meta={{ label: 'موقوف', tone: 'gray' }} />}</div>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-[13px]"><div><dt className="text-soft">جلسات الشهر</dt><dd className="text-[16px] font-bold">{num(done)}</dd></div><div><dt className="text-soft">إيراد الشهر</dt><dd className="text-[16px] font-bold">{num(f.billed)}</dd></div><div><dt className="text-soft">عمولة مستحقة</dt><dd className="text-[16px] font-bold">{num(dentistFinance(db, d.id).balance)}</dd></div></dl>
          <p className="mt-2 text-[13px] text-soft">{fmtTime(d.schedule.from)} – {fmtTime(d.schedule.to)}، {d.roomIds?.map((r) => byId(db.settings.rooms, r)?.name).join('، ') || 'بدون غرفة'}</p></Link></li>) })}</ul>}
      {!!others.length && <Panel flush title="باقي الفريق"><DataTable rows={others} columns={[{ key: 'n', header: 'الاسم', sort: (e) => e.name, cell: (e) => <span className="flex items-center gap-2.5"><Avatar name={e.name} size={34} /><b className="font-medium">{e.name}</b></span> }, { key: 'r', header: 'الوظيفة', sort: (e) => ROLE[e.role], cell: (e) => ROLE[e.role] }, { key: 'ph', header: 'الهاتف', cell: (e) => <bdi dir="ltr">{e.phone}</bdi> }, { key: 's', header: 'المواعيد', cell: (e) => `${fmtTime(e.schedule.from)} – ${fmtTime(e.schedule.to)}` }, { key: 'a', header: 'الحالة', cell: (e) => <Badge meta={e.active ? { label: 'على رأس العمل', tone: 'green' } : { label: 'موقوف', tone: 'gray' }} /> }]} onRow={(e) => nav(`/staff/${e.id}`)} empty={null} /></Panel>}
      {!list.length && <div className="panel"><Empty title="لا يوجد موظفون مطابقون" /></div>}
    </div>
  )
}

export function StaffProfile() {
  const { id = '' } = useParams(), db = useDB(), nav = useNavigate(), user = useCurrentUser(), st = useRange('30'), r = st.range, e = byId(db.employees, id), manage = ['manager', 'admin'].includes(user.role), T = today()
  const D = e?.role === 'dentist', appts = useMemo(() => db.appointments.filter((a) => a.dentistId === id), [db.appointments, id])
  const months = useMemo(() => [-2, -1, 0].map((n) => { const from = addMonths(T, n), to = n === 0 ? T : `${from.slice(0, 7)}-31`, f = dentistFinance(db, id, { from, to }); return { name: fmtMonth(from), full: fmtMonth(from), billed: f.billed, collected: f.collected } }), [db, id, T])
  if (!e || (user.role === 'dentist' && e.id !== user.id)) return <Empty title="الملف غير متاح" action={<Button onClick={() => nav('/staff')}>رجوع</Button>} />
  const inR = appts.filter((a) => inRange(a.date, r)), done = inR.filter((a) => a.status === 'completed').length, missed = inR.filter((a) => a.status === 'no_show').length, f = dentistFinance(db, id, r), all = dentistFinance(db, id)
  const inv = invoicesInRange(db, r).filter((i) => i.dentistId === id), sv = new Map<string, number>()
  for (const i of inv) for (const l of i.items) sv.set(l.name, (sv.get(l.name) ?? 0) + lineNet(l))
  return (
    <div className="space-y-4">
      <nav aria-label="مسار الصفحة" className="text-[13.5px] text-soft"><Link to="/staff" className="hover:text-brand">الأطباء والموظفون</Link> / <span className="text-ink">{e.name}</span></nav>
      <section className="panel flex flex-wrap items-center gap-4 p-4 sm:p-5"><Avatar name={e.name} size={72} /><div className="min-w-48 flex-1"><h1 className="text-[22px] font-bold">{e.name}</h1><p className="text-soft">{ROLE[e.role]}{e.specialty && `، ${e.specialty}`}</p>{!e.active && <Badge meta={{ label: 'موقوف', tone: 'gray' }} />}</div>
        {manage && <div className="flex gap-2">{D && all.balance > 0 && <Button variant="teal" icon={HandCoins} onClick={() => openDialog('expense', { category: COMMISSION_CATEGORY, dentistId: id, amount: all.balance, description: `عمولة ${e.name}` })}>صرف العمولة</Button>}<Button variant="outline" icon={Pencil} onClick={() => openDialog('employee', { id })}>تعديل</Button><IconButton icon={Trash2} label="حذف الموظف" tone="danger" onClick={async () => { if (await confirmDialog({ title: `حذف ${e.name}؟`, confirm: 'حذف الموظف', danger: true })) run(() => { deleteEmployee(id); nav('/staff') }, 'تم حذف الموظف') }} /></div>}</section>
      {D && <><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[17px] font-semibold">الأداء</h2><RangePicker state={st} presets={['7', '30', 'month', 'year', 'custom']} /></div>
        <Stats items={[{ label: 'المواعيد', value: num(inR.length), note: `إجمالي كل الفترات ${num(appts.length)}` }, { label: 'جلسات مكتملة', value: num(done), note: inR.length ? `${pct((done / inR.length) * 100)} من المواعيد` : undefined, tone: 'green' }, { label: 'لم يحضر', value: num(missed), tone: 'red' }, { label: 'إيراد الفواتير', value: money(f.billed), tone: 'blue', note: `متوسط ${money(inv.length ? sum(inv, (i) => invoiceAmounts(i).total) / inv.length : 0)}` }, { label: 'المحصّل', value: money(f.collected), tone: 'teal' }, { label: `عمولة الفترة (${f.rate}%)`, value: money(f.earned), note: 'على المحصّل فعليًا' }, { label: 'عمولة مصروفة', value: money(all.paidOut) }, { label: 'رصيد العمولة', value: money(all.balance), tone: 'amber', note: 'كل الفترات' }]} />
        <div className="grid items-start gap-4 lg:grid-cols-2"><Panel title="آخر 3 شهور"><Bars label="إيراد الطبيب شهريًا" height={210} data={months} series={[{ key: 'billed', label: 'فواتير', color: SERIES.blue }, { key: 'collected', label: 'محصّل', color: SERIES.teal }]} /></Panel><Panel title="إيراد حسب الخدمة"><Ranked rows={[...sv].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ id: k, label: k, value: v }))} /></Panel></div></>}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_2fr]"><Panel title="البيانات"><Dl rows={[['الهاتف', <bdi dir="ltr">{e.phone || '—'}</bdi>], ['البريد', <bdi dir="ltr">{e.email || '—'}</bdi>], ['أيام العمل', scheduleText(e)], ['ساعات العمل', `${fmtTime(e.schedule.from)} – ${fmtTime(e.schedule.to)}`], D && ['الغرف', e.roomIds?.map((x) => byId(db.settings.rooms, x)?.name).join('، ') || '—'], D && ['قيمة الكشف', money(e.consultationFee ?? 0)], D && ['نسبة العمولة', pct(e.commissionRate ?? 0)]]} /></Panel>
        {D ? <Panel flush title="المواعيد القادمة"><DataTable rows={appts.filter((a) => a.date >= T && a.status !== 'cancelled')} pageSize={8} columns={apptColumns({ patient: true, date: true }).filter((c) => c.key !== 'd')} sort={['when', 'asc']} onRow={(a) => openDialog('appointmentView', { id: a.id })} empty={<Empty title="لا توجد مواعيد قادمة" />} /></Panel>
          : <Panel title="ورديات الموظف"><ul className="divide-y">{db.shifts.filter((s) => s.employeeId === id).slice(-8).reverse().map((s) => <li key={s.id}><Link to={`/shifts/${s.id}`} className="flex justify-between py-2 hover:text-brand"><span>{s.number}&rlm;، {s.name}</span><span className="text-soft">{s.status === 'open' ? 'مفتوحة' : fmtStamp(s.closedAt)}</span></Link></li>)}{!db.shifts.some((s) => s.employeeId === id) && <li className="py-4 text-center text-soft">لا توجد ورديات مسجلة</li>}</ul></Panel>}</div>
    </div>
  )
}
