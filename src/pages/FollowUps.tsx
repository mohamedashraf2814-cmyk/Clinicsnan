import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarPlus, MessageCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { MessageLog } from '../types'
import { Button, Empty, PageHeader, Tabs } from '../components/ui'
import { PatientCell } from '../components/shared'
import { LastMessage, WhatsApp } from '../components/WhatsApp'
import { useCurrentUser, useDB } from '../store/db'
import { openDialog } from '../dialogs/open'
import { canOpen } from '../nav'
import { byId, indexBy, outstandingInvoices } from '../lib/finance'
import { addDays, daysBetween, fmtDate, fmtTime, money, plural, relDay, today } from '../lib/format'
import { MSG } from '../lib/whatsapp'

type Tab = 'appointments' | 'followups' | 'care' | 'due' | 'lab'
interface Item { id: string; patientId: string; kind: MessageLog['kind']; line: ReactNode; text: () => string; book?: { dentistId: string; date?: string } }
const HINT: Record<Tab, [string, string]> = {
  appointments: ['لا توجد مواعيد اليوم أو غدًا', 'تظهر هنا المواعيد المؤكدة لتذكير أصحابها'], followups: ['لا توجد متابعات مستحقة', 'تظهر هنا الزيارات التي حدد لها الطبيب موعد متابعة ولم يُحجز بعد'],
  care: ['لا توجد زيارات حديثة', 'تظهر هنا زيارات آخر يومين للاطمئنان على المريض'], due: ['لا توجد مبالغ مستحقة', 'كل الفواتير مسددة'], lab: ['لا توجد تركيبات جاهزة', 'تظهر هنا الحالات المستلمة من المعمل ولم تُسلَّم للمريض'],
}
export default function FollowUps() {
  const db = useDB(), nav = useNavigate(), user = useCurrentUser(), T = today(), [sp, setSp] = useSearchParams(), tab = (sp.get('tab') ?? 'appointments') as Tab, fin = canOpen(user.role, '/billing')
  const lists = useMemo<Record<Tab, Item[]>>(() => {
    const dr = (id: string) => byId(db.employees, id)?.name
    const booked = (pid: string) => (indexBy(db.appointments, 'patientId').get(pid) ?? []).some((a) => a.date >= T && a.status === 'confirmed')
    const due = new Map<string, { sum: number; oldest: string }>()
    for (const { inv, t } of outstandingInvoices(db)) { const x = due.get(inv.patientId); due.set(inv.patientId, { sum: (x?.sum ?? 0) + t.remaining, oldest: x && x.oldest < inv.dueDate ? x.oldest : inv.dueDate }) }
    return {
      appointments: db.appointments.filter((a) => a.status === 'confirmed' && a.date >= T && a.date <= addDays(T, 1)).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).map((a) => ({ id: a.id, patientId: a.patientId, kind: 'appointment', line: <><b>{relDay(a.date)} {fmtTime(a.start)}</b>، {dr(a.dentistId)}</>, text: () => MSG.appointment(db, a) })),
      followups: db.visits.filter((v) => v.status === 'completed' && v.followUp && v.followUp >= addDays(T, -60) && v.followUp <= addDays(T, 7) && !booked(v.patientId) && !db.visits.some((o) => o.patientId === v.patientId && o.date > v.date)).sort((a, b) => a.followUp.localeCompare(b.followUp)).map((v) => ({ id: v.id, patientId: v.patientId, kind: 'followUp', line: <><b className={v.followUp < T ? 'text-[#a32016]' : ''}>{relDay(v.followUp)}</b>، {dr(v.dentistId)}</>, text: () => MSG.followUp(db, v), book: { dentistId: v.dentistId, date: v.followUp < T ? T : v.followUp } })),
      care: db.visits.filter((v) => v.status === 'completed' && v.date >= addDays(T, -1)).reverse().map((v) => ({ id: v.id, patientId: v.patientId, kind: 'care', line: <><b>زيارة {relDay(v.date)}</b>، {dr(v.dentistId)}{v.instructions && '، بها تعليمات للمريض'}</>, text: () => MSG.care(db, v) })),
      due: [...due].sort((a, b) => a[1].oldest.localeCompare(b[1].oldest)).map(([pid, x]) => ({ id: pid, patientId: pid, kind: 'due', line: <><b>{money(x.sum)}</b>، {x.oldest < T ? <span className="text-[#a32016]">متأخر {plural(daysBetween(x.oldest, T), ['يومًا', 'يومين', 'أيام', 'يومًا'])}</span> : `يستحق ${fmtDate(x.oldest)}`}</>, text: () => MSG.due(db, pid) })),
      lab: db.labCases.filter((c) => c.status === 'received').map((c) => ({ id: c.id, patientId: c.patientId, kind: 'lab', line: <><b>{c.caseType}</b>، {dr(c.dentistId)}</>, text: () => MSG.lab(db, c), book: { dentistId: c.dentistId } })),
    }
  }, [db, T])
  const tabs: [Tab, string, number][] = [['appointments', 'تذكير المواعيد', lists.appointments.length], ['followups', 'متابعات الأطباء', lists.followups.length], ['care', 'اطمئنان بعد الزيارة', lists.care.length], ...(fin ? [['due', 'مبالغ مستحقة', lists.due.length] as [Tab, string, number]] : []), ['lab', 'تركيبات جاهزة', lists.lab.length]]
  const list = tab === 'due' && !fin ? [] : lists[tab]
  return (
    <div className="space-y-4">
      <PageHeader title="المتابعات" sub="اضغط واتساب لتفتح محادثة المريض والرسالة جاهزة، ثم أرسلها من هناك" />
      <div className="panel overflow-hidden">
        <Tabs<Tab> value={tab} onChange={(t) => setSp({ tab: t }, { replace: true })} options={tabs} />
        {list.length ? <ul className="divide-y">{list.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <button type="button" onClick={() => nav(`/patients/${x.patientId}`)} className="min-w-48 flex-1 text-start hover:text-brand"><PatientCell id={x.patientId} /></button>
          <div className="min-w-48 flex-1"><p>{x.line}</p><LastMessage kind={x.kind} refId={x.id} /></div>
          <div className="flex gap-2">{x.book && canOpen(user.role, '/appointments') && <Button variant="outline" icon={CalendarPlus} onClick={() => openDialog('appointment', { patientId: x.patientId, ...x.book })}>حجز</Button>}<WhatsApp patientId={x.patientId} kind={x.kind} refId={x.id} text={x.text} /></div>
        </li>)}</ul> : <Empty icon={MessageCircle} title={HINT[tab][0]} body={HINT[tab][1]} />}
      </div>
    </div>
  )
}
