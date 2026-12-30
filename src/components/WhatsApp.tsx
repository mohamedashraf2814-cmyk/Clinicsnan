import { MessageCircle } from 'lucide-react'
import type { ID, MessageLog } from '../types'
import { useDB } from '../store/db'
import { toast } from '../store/ui'
import { openDialog } from '../dialogs/open'
import { recordMessage } from '../services/system'
import { byId, indexBy } from '../lib/finance'
import { dayOf, fmtTime, relDay, timeOf } from '../lib/format'
import { patientWa, waLink } from '../lib/whatsapp'
import { cx } from './ui'

/** يفتح محادثة المريض والرسالة مكتوبة؛ الإرسال النهائي بضغطة من واتساب نفسه */
export function WhatsApp({ patientId, kind, refId, text, label = 'واتساب', icon, size = 'md', className }: { patientId: ID; kind: MessageLog['kind']; refId: ID; text: () => string; label?: string; icon?: boolean; size?: 'sm' | 'md'; className?: string }) {
  const p = byId(useDB().patients, patientId), number = patientWa(p), title = `${label} إلى ${p?.name ?? 'المريض'}`
  const cls = cx(icon ? 'inline-grid size-9 shrink-0 place-items-center rounded-lg text-[#14733f] transition-colors hover:bg-[#e2f4e7]' : cx('inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[9px] bg-[#14733f] font-medium whitespace-nowrap text-white transition-colors hover:bg-[#0f5c32]', size === 'sm' ? 'min-h-8.5 px-2.5 text-[13px]' : 'min-h-10 px-3.5'), className)
  const body = <><MessageCircle size={size === 'sm' ? 15 : 17} />{!icon && label}</>
  if (!number) return <button type="button" title={title} aria-label={title} className={cx(cls, 'opacity-55')} onClick={(e) => { e.stopPropagation(); toast(`رقم ${p?.name ?? 'المريض'} ليس رقم موبايل صالحًا لواتساب، صحّحه أولًا`, 'error'); if (p) openDialog('patient', { id: p.id }) }}>{body}</button>
  return <a href={waLink(number, text())} target="_blank" rel="noopener noreferrer" title={title} aria-label={title} className={cls} onClick={(e) => { e.stopPropagation(); recordMessage(patientId, kind, refId) }}>{body}</a>
}
export const LastMessage = ({ kind, refId }: { kind: MessageLog['kind']; refId: ID }) => {
  const m = indexBy(useDB().messages, 'refId').get(refId)?.filter((x) => x.kind === kind).at(-1)
  return m ? <span className="text-[12.5px] font-medium text-[#1d6636]">فُتح واتساب {relDay(dayOf(m.at))} {fmtTime(timeOf(m.at))}</span> : <span className="text-[12.5px] text-faint">لم تُرسل بعد</span>
}
