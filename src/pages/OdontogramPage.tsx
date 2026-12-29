import { Link, useSearchParams } from 'react-router-dom'
import { ClipboardList, FolderOpen, Smile } from 'lucide-react'
import { Button, Empty, PageHeader } from '../components/ui'
import { Odontogram } from '../components/Odontogram'
import { PatientPicker } from '../dialogs/people'
import { openDialog } from '../dialogs/open'
import { useDB } from '../store/db'
import { byId, indexBy } from '../lib/finance'
import { fmtAge, today } from '../lib/format'

export default function OdontogramPage() {
  const db = useDB(), [sp, setSp] = useSearchParams()
  // يبدأ بالمريض الموجود داخل الجلسة، وإلا بصاحب أكثر الحالات تسجيلًا
  const inside = db.appointments.filter((a) => a.date === today() && a.status === 'in_session').map((a) => a.patientId).sort((a, b) => (indexBy(db.teeth, 'patientId').get(b)?.length ?? 0) - (indexBy(db.teeth, 'patientId').get(a)?.length ?? 0))[0]
  const richest = [...indexBy(db.teeth, 'patientId')].sort((a, b) => b[1].length - a[1].length)[0]?.[0]
  const id = sp.get('patient') ?? (inside && (indexBy(db.teeth, 'patientId').get(inside)?.length ?? 0) > 2 ? inside : richest) ?? '', p = byId(db.patients, id)
  return (
    <div className="space-y-4">
      <PageHeader title="مخطط الأسنان" sub="ترقيم FDI. اضغط على أي سن لتسجيل حالته وأسطحه">{p && <><Link to={`/patients/${id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-[9px] border border-[#cbd5e1] bg-white px-3.5 font-medium hover:bg-tint"><FolderOpen size={17} />ملف المريض</Link><Button icon={ClipboardList} onClick={() => openDialog('plan', { patientId: id })}>خطة علاج</Button></>}</PageHeader>
      <div className="panel flex flex-wrap items-center gap-3 p-3"><div className="min-w-64 flex-1 sm:max-w-md"><PatientPicker value={id} onChange={(v) => setSp({ patient: v }, { replace: true })} /></div>{p && <span className="text-soft">{p.number}&rlm;، {fmtAge(p.birthDate)}</span>}{!!p?.allergies.length && <b className="text-[#a32016]">حساسية: {p.allergies.join('، ')}</b>}</div>
      {p ? <Odontogram key={id} patientId={id} /> : <div className="panel"><Empty icon={Smile} title="اختر مريضًا لعرض مخطط أسنانه" /></div>}
    </div>
  )
}
