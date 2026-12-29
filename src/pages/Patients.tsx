import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileDown, Pencil, Trash2, UserPlus } from 'lucide-react'
import type { Patient, PatientStatus } from '../types'
import { Badge, Button, DataTable, Empty, FilterBar, IconButton, PageHeader, SearchInput, Select } from '../components/ui'
import { PatientCell } from '../components/shared'
import { DentistSelect } from '../dialogs/people'
import { useDB } from '../store/db'
import { confirmDialog, run } from '../store/ui'
import { deletePatient, patientStatus } from '../services/patients'
import { openDialog } from '../dialogs/open'
import { exportCSV } from '../lib/files'
import { indexBy, patientBalance } from '../lib/finance'
import { ageOf, fmtAge, fmtDate, matches, money, num, today } from '../lib/format'
import { PATIENT } from '../lib/status'

export const askDeletePatient = async (p: Patient, done?: () => void) => { if (await confirmDialog({ title: `حذف ملف ${p.name}؟`, body: 'سيُحذف الملف ومواعيده وزياراته ومخطط أسنانه نهائيًا من هذه الجلسة.', confirm: 'حذف الملف', danger: true })) run(() => { deletePatient(p.id); done?.() }, 'تم حذف الملف') }

export default function Patients() {
  const db = useDB(), nav = useNavigate()
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [gender, setG] = useState(''), [age, setAge] = useState(''), [flag, setFlag] = useState(''), [dentist, setD] = useState('')
  const info = useMemo(() => new Map(db.patients.map((p) => { const ap = (indexBy(db.appointments, 'patientId').get(p.id) ?? []).filter((a) => a.status === 'completed'); return [p.id, { status: patientStatus(db, p.id), due: patientBalance(db, p.id).remaining, last: ap.reduce((m, a) => (a.date > m ? a.date : m), ''), visits: ap.length }] })), [db])
  const rows = useMemo(() => db.patients.filter((p) => {
    const i = info.get(p.id), a = ageOf(p.birthDate)
    return matches(q, p.name, p.phone, p.phone2, p.number, p.address) && (!status || i?.status === status) && (!gender || p.gender === gender)
      && (!age || (age === 'child' ? a < 13 : age === 'teen' ? a >= 13 && a < 18 : age === 'adult' ? a >= 18 && a < 60 : a >= 60))
      && (!flag || (flag === 'due' ? (i?.due ?? 0) > 0 : flag === 'allergy' ? p.allergies.length > 0 : flag === 'chronic' ? p.chronic.length > 0 : p.registeredAt.slice(0, 7) === today().slice(0, 7)))
      && (!dentist || (indexBy(db.appointments, 'patientId').get(p.id) ?? []).some((x) => x.dentistId === dentist))
  }), [db, q, status, gender, age, flag, dentist, info])
  const active = q || status || gender || age || flag || dentist
  return (
    <>
      <PageHeader title="المرضى" sub={`${num(rows.length)} من ${num(db.patients.length)} ملف`}><Button variant="outline" icon={FileDown} onClick={() => exportCSV('المرضى', ['رقم الملف', 'الاسم', 'الهاتف', 'العمر', 'تاريخ التسجيل', 'المستحق'], rows.map((p) => [p.number, p.name, p.phone, ageOf(p.birthDate), p.registeredAt, info.get(p.id)?.due ?? 0]))}>تصدير CSV</Button><Button icon={UserPlus} onClick={() => openDialog('patient', {})}>مريض جديد</Button></PageHeader>
      <div className="panel overflow-hidden">
        <FilterBar><SearchInput className="w-full sm:w-72" value={q} onChange={setQ} placeholder="اسم، هاتف، رقم ملف، أو عنوان" />
          <Select aria-label="الحالة" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="كل الحالات" options={(Object.keys(PATIENT) as PatientStatus[]).map((k) => [k, PATIENT[k].label] as const)} />
          <Select aria-label="السن" value={age} onChange={(e) => setAge(e.target.value)} placeholder="كل الأعمار" options={[['child', 'أطفال حتى 12'], ['teen', 'من 13 إلى 17'], ['adult', 'من 18 إلى 59'], ['old', '60 فأكثر']]} />
          <Select aria-label="النوع" value={gender} onChange={(e) => setG(e.target.value)} placeholder="ذكور وإناث" options={[['male', 'ذكور'], ['female', 'إناث']]} />
          <Select aria-label="تصفية إضافية" value={flag} onChange={(e) => setFlag(e.target.value)} placeholder="بدون تصفية إضافية" options={[['due', 'عليه مستحقات'], ['allergy', 'لديه حساسية'], ['chronic', 'مرض مزمن'], ['new', 'مسجل هذا الشهر']]} />
          <DentistSelect all="كل الأطباء" value={dentist} onChange={setD} />
          {active && <Button size="sm" variant="ghost" onClick={() => { setQ(''); setStatus(''); setG(''); setAge(''); setFlag(''); setD('') }}>مسح التصفية</Button>}</FilterBar>
        <DataTable<Patient> rows={rows} sort={['reg', 'desc']} onRow={(p) => nav(`/patients/${p.id}`)} empty={<Empty title="لا يوجد مرضى مطابقون" body="غيّر كلمات البحث أو سجّل مريضًا جديدًا" action={<Button icon={UserPlus} onClick={() => openDialog('patient', {})}>مريض جديد</Button>} />}
          columns={[
            { key: 'name', header: 'المريض', sort: (p) => p.name, cell: (p) => <PatientCell id={p.id} /> }, { key: 'phone', header: 'الهاتف', cell: (p) => <bdi className="tnum" dir="ltr">{p.phone}</bdi> },
            { key: 'age', header: 'العمر', sort: (p) => ageOf(p.birthDate), cell: (p) => fmtAge(p.birthDate) }, { key: 'last', header: 'آخر زيارة', sort: (p) => info.get(p.id)?.last ?? '', cell: (p) => fmtDate(info.get(p.id)?.last) },
            { key: 'reg', header: 'التسجيل', sort: (p) => p.registeredAt + p.number, cell: (p) => fmtDate(p.registeredAt) }, { key: 'due', header: 'المستحق', end: true, sort: (p) => info.get(p.id)?.due ?? 0, cell: (p) => { const d = info.get(p.id)?.due ?? 0; return <span className={d ? 'font-semibold text-[#a32016]' : 'text-faint'}>{money(d)}</span> } },
            { key: 'st', header: 'الحالة', cell: (p) => <Badge meta={PATIENT[info.get(p.id)?.status ?? 'new']} /> },
          ]}
          actions={(p) => <><IconButton icon={Pencil} label="تعديل" onClick={() => openDialog('patient', { id: p.id })} /><IconButton icon={Trash2} label="حذف" tone="danger" onClick={() => askDeletePatient(p)} /></>} />
      </div>
    </>
  )
}
