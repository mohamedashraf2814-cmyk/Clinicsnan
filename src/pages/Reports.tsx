import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileDown, Printer } from 'lucide-react'
import type { PaymentMethod } from '../types'
import { Button, DataTable, Empty, FilterBar, PageHeader, Panel, RangePicker, Select, Stats, cx, rangeText, useRange, type Preset } from '../components/ui'
import { Bars, Ranked, SERIES } from '../components/charts'
import { DentistSelect } from '../dialogs/people'
import { useDB } from '../store/db'
import { printDoc } from '../store/ui'
import { exportCSV } from '../lib/files'
import { byId } from '../lib/finance'
import { money, num } from '../lib/format'
import { REPORTS, show, type Filters } from '../lib/reports'
import { METHOD, METHODS } from '../lib/status'
import { Doc } from '../print/docs'

const PRESET: Partial<Record<string, Preset>> = { monthly: 'year', annual: 'year', net: 'year', outstanding: 'year', lab: 'year' }
export default function Reports() {
  const [sp, setSp] = useSearchParams(), id = sp.get('r') ?? 'daily', rep = REPORTS.find((r) => r.id === id) ?? REPORTS[0]
  return (
    <div className="space-y-4">
      <PageHeader title="التقارير" sub="كل رقم محسوب من سجلات العيادة نفسها" />
      <div className="grid items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <Select aria-label="اختر التقرير" className="lg:hidden" value={rep.id} onChange={(e) => setSp({ r: e.target.value })} options={REPORTS.map((r) => [r.id, r.title] as const)} />
        <nav aria-label="قائمة التقارير" className="panel sticky top-20 hidden p-2 lg:block">{REPORTS.map((r) => <button type="button" key={r.id} aria-current={r.id === rep.id} onClick={() => setSp({ r: r.id })} className={cx('block min-h-10 w-full rounded-lg px-3 text-start', r.id === rep.id ? 'bg-navy font-semibold text-white' : 'hover:bg-canvas')}>{r.title}</button>)}</nav>
        <Body key={rep.id} rep={rep} />
      </div>
    </div>
  )
}
function Body({ rep }: { rep: (typeof REPORTS)[number] }) {
  const db = useDB(), st = useRange(PRESET[rep.id] ?? '30'), [f, setF] = useState<Omit<Filters, 'range'>>({ dentist: '', method: '', status: '' })
  const x = useMemo(() => rep.run(db, { ...f, range: st.range }), [db, rep, f, st.range]), rows = useMemo(() => x.rows.map((r, i) => ({ id: String(i), r })), [x])
  const note = [rangeText(st.range), byId(db.employees, f.dentist)?.name, f.method && METHOD[f.method], rep.statuses?.find(([k]) => k === f.status)?.[1]].filter(Boolean).join('، ')
  const print = () => printDoc(`تقرير ${rep.title}`, <Doc title={`تقرير ${rep.title}`} meta={<p>{note}</p>}><div className="mb-4 flex flex-wrap gap-x-10 gap-y-2">{x.stats.map(([k, v]) => <p key={k}>{k}<br /><b className="text-[16px]">{v}</b></p>)}</div><table><thead><tr>{x.cols.map(([h]) => <th key={h}>{h}</th>)}</tr></thead><tbody>{x.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{show(c, x.cols[j][1])}</td>)}</tr>)}{x.totals && <tr>{x.totals.map((c, j) => <td key={j}><b>{c === '' ? '' : j ? show(c, x.cols[j][1]) : c}</b></td>)}</tr>}</tbody></table></Doc>)
  const c = x.chart, fmt = c?.money ? money : num
  return (
    <div className="min-w-0 space-y-4">
      <div className="panel"><div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3"><div><h2 className="text-[18px] font-bold">{rep.title}</h2><p className="text-[13.5px] text-soft">{rep.about}</p></div><div className="flex gap-2"><Button variant="outline" size="sm" icon={FileDown} disabled={!x.rows.length} onClick={() => exportCSV(`تقرير ${rep.title}`, x.cols.map((k) => k[0]), x.rows)}>CSV</Button><Button variant="outline" size="sm" icon={Printer} onClick={print}>طباعة</Button></div></div>
        <FilterBar><RangePicker state={st} />{rep.filters.includes('dentist') && <span className="[&>select]:w-auto"><DentistSelect all="كل الأطباء" value={f.dentist} onChange={(v) => setF({ ...f, dentist: v })} /></span>}{rep.filters.includes('method') && <Select aria-label="طريقة الدفع" placeholder="كل طرق الدفع" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as PaymentMethod | '' })} options={METHODS.map((m) => [m, METHOD[m]] as const)} />}{rep.statuses && <Select aria-label="الحالة" placeholder="كل الحالات" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} options={rep.statuses} />}</FilterBar></div>
      <Stats cols={x.stats.length === 3 ? 3 : 4} items={x.stats.map(([label, value]) => ({ label, value }))} />
      {c && <Panel>{c.type === 'bars' ? <Bars label={rep.title} data={c.data as unknown as Record<string, string | number>[]} format={fmt} series={[{ key: 'a', label: c.a, color: SERIES.blue }, ...(c.b ? [{ key: 'b', label: c.b, color: rep.id === 'net' ? SERIES.orange : SERIES.teal }] : [])]} /> : <Ranked format={fmt} color={rep.id === 'expenses' ? SERIES.orange : SERIES.blue} rows={c.data.map((d) => ({ id: d.name, label: d.name, value: d.a }))} />}</Panel>}
      <div className="panel overflow-hidden"><DataTable rows={rows} pageSize={15} empty={<Empty title="لا توجد بيانات في هذه الفترة" body="وسّع الفترة أو غيّر التصفية" />} columns={x.cols.map(([header, k], i) => ({ key: String(i), header, end: k === 'money' || k === 'num' || k === 'pct', sort: (y: (typeof rows)[number]) => (k === 'text' || k === 'date' ? String(y.r[i]) : Number(y.r[i])), cell: (y: (typeof rows)[number]) => (i === 0 ? <b className="font-medium">{show(y.r[i], k)}</b> : show(y.r[i], k)) }))} foot={x.totals && <tr>{x.totals.map((t, j) => <td key={j} className={cx('cell tnum', x.cols[j][1] !== 'text' && x.cols[j][1] !== 'date' && 'text-end whitespace-nowrap')}>{t === '' ? '' : j ? show(t, x.cols[j][1]) : t}</td>)}</tr>} /></div>
    </div>
  )
}
