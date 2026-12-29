import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge, Button, DataTable, Empty, FilterBar, IconButton, PageHeader, SearchInput, Select } from '../components/ui'
import { useCurrentUser, useDB } from '../store/db'
import { confirmDialog, run } from '../store/ui'
import { deleteTreatment, saveTreatment } from '../services/clinical'
import { openDialog } from '../dialogs/open'
import { matches, money, num } from '../lib/format'

export default function Services() {
  const db = useDB(), user = useCurrentUser(), [q, setQ] = useState(''), [cat, setC] = useState(''), [act, setA] = useState(''), manage = ['manager', 'admin'].includes(user.role)
  const used = useMemo(() => { const m = new Map<string, number>(); for (const i of db.invoices) if (!i.cancelled) for (const l of i.items) if (l.serviceId) m.set(l.serviceId, (m.get(l.serviceId) ?? 0) + l.qty); return m }, [db.invoices])
  const rows = db.treatments.filter((s) => matches(q, s.name, s.description) && (!cat || s.category === cat) && (!act || (act === 'on') === s.active))
  return (
    <>
      <PageHeader title="الخدمات والأسعار" sub="أسعار تجريبية قابلة للتعديل، وليست أسعار سوق">{manage && <Button icon={Plus} onClick={() => openDialog('service', {})}>إضافة خدمة</Button>}</PageHeader>
      <div className="panel overflow-hidden"><FilterBar><SearchInput className="w-full sm:w-72" value={q} onChange={setQ} placeholder="ابحث عن خدمة" /><Select aria-label="التصنيف" placeholder="كل التصنيفات" value={cat} onChange={(e) => setC(e.target.value)} options={[...new Set(db.treatments.map((t) => t.category))].map((c) => [c, c] as const)} /><Select aria-label="الحالة" placeholder="النشطة والموقوفة" value={act} onChange={(e) => setA(e.target.value)} options={[['on', 'نشطة'], ['off', 'موقوفة']]} /></FilterBar>
        <DataTable rows={rows} pageSize={20} onRow={manage ? (s) => openDialog('service', { id: s.id }) : undefined} empty={<Empty title="لا توجد خدمات مطابقة" />} columns={[
          { key: 'n', header: 'الخدمة', sort: (s) => s.name, cell: (s) => <><b className="block font-medium">{s.name}</b><span className="text-[13px] font-normal text-soft">{s.description}</span></> }, { key: 'c', header: 'التصنيف', sort: (s) => s.category, cell: (s) => s.category }, { key: 'm', header: 'المدة', sort: (s) => s.minutes, cell: (s) => `${s.minutes} دقيقة` }, { key: 'u', header: 'مرات البيع', end: true, sort: (s) => used.get(s.id) ?? 0, cell: (s) => num(used.get(s.id) ?? 0) }, { key: 'p', header: 'السعر', end: true, sort: (s) => s.price, cell: (s) => <b>{money(s.price)}</b> }, { key: 'a', header: 'الحالة', cell: (s) => <Badge meta={s.active ? { label: 'نشطة', tone: 'green' } : { label: 'موقوفة', tone: 'gray' }} /> },
        ]} actions={manage ? (s) => <><IconButton icon={Pencil} label="تعديل" onClick={() => openDialog('service', { id: s.id })} /><IconButton icon={Trash2} label="حذف" tone="danger" onClick={async () => { const n = used.get(s.id); if (n) { if (await confirmDialog({ title: 'الخدمة مستخدمة في فواتير', body: `بيعت ${num(n)} مرة، لذلك يمكن إيقافها فقط حتى تبقى التقارير صحيحة.`, confirm: 'إيقاف الخدمة' })) { const { id: _, ...rest } = s; run(() => saveTreatment({ ...rest, active: false }, s.id), 'تم إيقاف الخدمة') } } else if (await confirmDialog({ title: `حذف ${s.name}؟`, confirm: 'حذف الخدمة', danger: true })) run(() => deleteTreatment(s.id), 'تم حذف الخدمة') }} /></> : undefined} /></div>
    </>
  )
}
