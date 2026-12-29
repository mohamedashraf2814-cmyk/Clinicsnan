import { Fragment, useEffect, useMemo, useState } from 'react'
import { History, Printer, RotateCcw } from 'lucide-react'
import type { DentalToothCondition, ID, Surface, SurfaceMark, ToothCondition } from '../types'
import { CONDITION, CONDITIONS, PERMANENT, PRIMARY, isPrimary, surfaceName, toggleCondition, toothKind, toothName, type Dentition } from '../lib/dental'
import { ageOf, fmtStamp } from '../lib/format'
import { byId, indexBy } from '../lib/finance'
import { useDB } from '../store/db'
import { printDoc, run, toast } from '../store/ui'
import { saveTooth } from '../services/clinical'
import { Surfaces, ToothSide } from './Tooth'
import { Alert, Button, cx, Field, Modal, Segmented, Textarea } from './ui'
import { ToothChartDoc } from '../print/docs'

type Teeth = Map<number, DentalToothCondition>
const describe = (t: number, r?: DentalToothCondition) => `السن ${t}، ${toothName(t)}: ${r?.conditions.length ? r.conditions.map((c) => CONDITION[c].label).join('، ') : 'سليم'}`

/** المخطط التفصيلي: الجذور والتيجان وأسطح كل سن */
export function ChartView({ teeth, dentition, selected, onSelect }: { teeth: Teeth; dentition: Dentition; selected?: number | null; onSelect?: (t: number) => void }) {
  const set = dentition === 'permanent' ? PERMANENT : PRIMARY
  const row = (list: number[], up: boolean) => (
    <div className="flex justify-center" dir="ltr">
      {list.map((t, i) => {
        const r = teeth.get(t)
        const parts = [
          <span key="n" className={cx('tnum text-[13px] font-semibold', selected === t ? 'text-white' : 'text-soft')}>{t}</span>,
          <span key="s" className={cx('flex h-24', up ? 'items-end' : 'items-start')}><ToothSide tooth={t} rec={r} /></span>,
          <Surfaces key="o" tooth={t} rec={r} />,
        ]
        return (
          <Fragment key={t}>
            {i === list.length / 2 && <span aria-hidden className="mx-1 w-px self-stretch bg-[#aebccb]" />}
            <button type="button" disabled={!onSelect} onClick={() => onSelect?.(t)} aria-label={describe(t, r)} aria-pressed={selected === t} style={{ animationDelay: `${Math.abs(i - list.length / 2 + 0.5) * 28}ms` }}
              className={cx(onSelect && (up ? 'erupt-up' : 'erupt-down'), 'flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-0.5 py-2 transition-colors', toothKind(t) === 'molar' ? 'flex-[1.3]' : 'flex-1', selected === t ? 'bg-navy' : onSelect && 'hover:bg-[#e3ecf6]')}>
              {up ? parts : [...parts].reverse()}
            </button>
          </Fragment>
        )
      })}
    </div>
  )
  return (
    <div className="scroller">
      <div className={cx('mx-auto', dentition === 'permanent' ? 'min-w-[760px]' : 'max-w-[640px] min-w-[430px]')}>
        <JawLabels text="الفك العلوي" />
        {row(set.upper, true)}
        <div aria-hidden className="my-1 h-px bg-[#aebccb]" />
        {row(set.lower, false)}
        <JawLabels text="الفك السفلي" />
      </div>
    </div>
  )
}
const JawLabels = ({ text }: { text: string }) => <div dir="ltr" className="grid grid-cols-3 px-2 py-1 text-[13px] text-soft"><span dir="rtl" className="text-left">يمين المريض</span><span className="text-center font-semibold text-ink">{text}</span><span dir="rtl" className="text-right">يسار المريض</span></div>

// ─── منظر القوس: كل الأسنان في شاشة واحدة على الموبايل ───
const W = 360, H = 520
function archPositions(dentition: Dentition) {
  const set = dentition === 'permanent' ? PERMANENT : PRIMARY
  const out: { t: number; x: number; y: number; rot: number; nx: number; ny: number; w: number; h: number }[] = []
  const k = dentition === 'permanent' ? 1 : 1.14
  const width = (t: number) => ({ incisor: 25, canine: 26, premolar: 27, molar: 35 })[toothKind(t)] * k
  const rx = dentition === 'permanent' ? 118 : 88, ry = dentition === 'permanent' ? 188 : 134
  for (const up of [true, false]) {
    const list = up ? set.upper : set.lower, cy = up ? 236 : H - 236, dir = up ? -1 : 1
    const baseY = dentition === 'permanent' ? cy : up ? 212 : H - 212
    // توزيع متساوٍ على طول القوس وفق عرض كل سن
    const pts: [number, number, number][] = [[-rx, 0, 0]]
    for (let i = 1; i <= 600; i++) { const a = Math.PI - (Math.PI * i) / 600, x = rx * Math.cos(a), y = ry * Math.sin(a), [px, py, pl] = pts[i - 1]; pts.push([x, y, pl + Math.hypot(x - px, y - py)]) }
    const len = pts[600][2], total = list.reduce((s, t) => s + width(t), 0), f = len / total
    let acc = 0
    for (const t of list) {
      const mid = (acc + width(t) / 2) * f
      acc += width(t)
      const i = Math.max(1, pts.findIndex((p) => p[2] >= mid)), [x, y] = pts[i]
      let nx = x / rx ** 2, ny = y / ry ** 2
      const l = Math.hypot(nx, ny); nx /= l; ny /= l
      out.push({ t, x: W / 2 + x, y: baseY + dir * y, rot: (Math.atan2(dir * ny, nx) * 180) / Math.PI + 90, nx, ny: dir * ny, w: Math.min(width(t) * f, 40) - 2.5, h: toothKind(t) === 'molar' ? 33 : toothKind(t) === 'premolar' ? 30 : 23 })
    }
  }
  return out
}
export function ArchView({ teeth, dentition, selected, onSelect }: { teeth: Teeth; dentition: Dentition; selected?: number | null; onSelect: (t: number) => void }) {
  const pos = useMemo(() => archPositions(dentition), [dentition])
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-[430px] select-none" role="group" aria-label="قوس الأسنان">
      <text x={W / 2} y={dentition === 'permanent' ? 150 : 160} textAnchor="middle" className="fill-ink text-[14px] font-semibold">الفك العلوي</text>
      <text x={W / 2} y={H - (dentition === 'permanent' ? 140 : 150)} textAnchor="middle" className="fill-ink text-[14px] font-semibold">الفك السفلي</text>
      <line x1={W / 2} x2={W / 2} y1={175} y2={H - 175} stroke="#c3cfdb" strokeDasharray="3 4" />
      <text x={W / 2 - 10} y={H / 2 + 4} textAnchor="end" direction="ltr" className="fill-soft text-[12px]">يمين المريض</text>
      <text x={W / 2 + 10} y={H / 2 + 4} textAnchor="start" direction="ltr" className="fill-soft text-[12px]">يسار المريض</text>
      {pos.map(({ t, x, y, rot, nx, ny, w, h }) => {
        const r = teeth.get(t), c = r?.conditions ?? [], on = selected === t, has = (k: ToothCondition) => c.includes(k)
        const molar = toothKind(t) === 'molar', front = t % 10 <= 3
        const fill = has('missing') ? 'none' : has('implant') && !has('crown') ? '#bfe5e2' : has('crown') ? '#f0cd7c' : '#fffdf8'
        const spot = has('caries') ? CONDITION.caries.color : has('filling') ? CONDITION.filling.color : null
        return (
          <g key={t} style={{ animationDelay: `${Math.abs(x - W / 2) * 1.6}ms` }} role="button" tabIndex={0} aria-label={describe(t, r)} aria-pressed={on} onClick={() => onSelect(t)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(t) } }} className="tooth-in cursor-pointer outline-none [&:focus-visible>g>rect]:stroke-brand">
            <circle cx={x + nx * 5} cy={y + ny * 5} r="21" fill="transparent" />
            <g transform={`translate(${x} ${y}) rotate(${rot})`}>
              <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={front ? 9 : 10} fill={fill} stroke={on ? '#0b2545' : has('missing') ? CONDITION.missing.color : '#8ea0b4'} strokeWidth={on ? 3 : 1.3} strokeDasharray={has('missing') ? '3 3' : undefined} opacity={has('extracted') ? 0.45 : 1} />
              {!c.some((k) => k === 'missing' || k === 'extracted') && <path d={molar ? `M${-w * 0.28} 0H${w * 0.28}M0 ${-h * 0.28}V${h * 0.28}` : front ? `M${-w * 0.3} 0H${w * 0.3}` : `M${-w * 0.25} 0H${w * 0.25}`} stroke="#b8c5d2" strokeWidth="1.3" strokeLinecap="round" />}
              {spot && <circle r={molar ? 7 : 5.5} fill={spot} />}
              {has('filling') && has('caries') && <circle r="3" fill={CONDITION.filling.color} />}
              {has('root_canal') && <circle r={molar ? 10.5 : 8.5} fill="none" stroke={CONDITION.root_canal.color} strokeWidth="2.6" />}
              {has('implant') && <path d={`M-6 -5L6 -8M-6 1L6 -2M-6 7L6 4`} stroke={CONDITION.implant.color} strokeWidth="2.2" strokeLinecap="round" />}
              {has('perio') && <path d={`M${-w / 2 + 3} ${-h / 2 - 1}H${w / 2 - 3}`} stroke={CONDITION.perio.color} strokeWidth="3.6" strokeLinecap="round" />}
              {has('extracted') && <path d="M-9 -9L9 9M9 -9L-9 9" stroke={CONDITION.extracted.color} strokeWidth="3" strokeLinecap="round" />}
              {has('follow_up') && <circle cx={w / 2 - 3} cy={-h / 2 + 3} r="4.5" fill={CONDITION.follow_up.color} stroke="#fff" strokeWidth="1.3" />}
            </g>
            <text x={x + nx * (h / 2 + 11)} y={y + ny * (h / 2 + 11) + 4} textAnchor="middle" className={cx('tnum text-[11.5px]', on ? 'fill-ink font-bold' : 'fill-soft font-medium')}>{t}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** عينة مصغرة لكل حالة كما تظهر على السن نفسه */
export const Legend = ({ counts }: { counts?: Partial<Record<ToothCondition, number>> }) => (
  <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="دليل الألوان">
    {CONDITIONS.map((c) => (
      <li key={c} className="flex items-center gap-1.5 text-[13px]">
        <span className="grid h-9 w-6 place-items-center overflow-hidden"><ToothSide tooth={11} rec={{ conditions: c === 'sound' ? [] : [c], surfaces: {} }} height={36} /></span>
        <span>{CONDITION[c].label}{!!counts?.[c] && <b className="tnum"> ({counts[c]})</b>}</span>
      </li>
    ))}
  </ul>
)

export function ToothEditor({ patientId, tooth, rec, onDone }: { patientId: ID; tooth: number; rec?: DentalToothCondition; onDone?: () => void }) {
  const db = useDB()
  const [conditions, setC] = useState<ToothCondition[]>(rec?.conditions.filter((c) => c !== 'sound') ?? [])
  const [surfaces, setS] = useState(rec?.surfaces ?? {})
  const [note, setNote] = useState(rec?.note ?? '')
  const [brush, setBrush] = useState<SurfaceMark>('caries')
  useEffect(() => { setC(rec?.conditions.filter((c) => c !== 'sound') ?? []); setS(rec?.surfaces ?? {}); setNote(rec?.note ?? '') }, [tooth, rec, patientId])

  const pick = (c: ToothCondition) => {
    const next = toggleCondition(conditions, c)
    setC(next)
    setS((s) => Object.fromEntries(Object.entries(s).filter(([, m]) => next.includes(m))))
  }
  const paint = (s: Surface) => {
    if (conditions.some((c) => c === 'missing' || c === 'extracted' || c === 'implant')) return toast('السن غير موجود، لا يمكن تحديد أسطحه', 'info')
    const next = { ...surfaces }
    if (next[s] === brush) delete next[s]; else next[s] = brush
    setS(next)
    const marks = new Set(Object.values(next))
    setC((c) => [...c.filter((x) => x !== 'caries' && x !== 'filling'), ...(['caries', 'filling'] as const).filter((m) => marks.has(m))])
  }
  const live = { conditions, surfaces }
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <span className="grid h-28 w-20 shrink-0 place-items-center rounded-xl bg-canvas"><ToothSide tooth={tooth} rec={live} height={96} /></span>
        <div><p className="tnum text-[30px] leading-none font-bold">{tooth}</p><p className="mt-1.5 text-soft">{toothName(tooth)}</p>{rec && <p className="mt-0.5 text-[12.5px] text-faint">آخر تعديل {fmtStamp(rec.updatedAt)}</p>}</div>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-soft">الحالة (يمكن اختيار أكثر من حالة)</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {CONDITIONS.map((c) => {
            const on = c === 'sound' ? !conditions.length : conditions.includes(c)
            return <button type="button" key={c} aria-pressed={on} onClick={() => pick(c)} className={cx('flex min-h-10 items-center gap-2 rounded-[9px] border px-2.5 text-start text-[13.5px] transition-colors', on ? 'border-navy bg-navy text-white' : 'border-[#cbd5e1] bg-white hover:bg-tint')}><span className="size-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: CONDITION[c].color }} />{CONDITION[c].label}</button>
          })}
        </div>
      </fieldset>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[13px] font-medium text-soft">أسطح السن</span><Segmented label="علامة السطح" value={brush} onChange={setBrush} options={[['caries', 'تسوس'], ['filling', 'حشو']]} /></div>
        <div className="flex items-center gap-4"><Surfaces tooth={tooth} rec={live} size={112} onPick={paint} />
          <ul className="min-w-0 space-y-1 text-[13px]">{(['M', 'D', 'O', 'B', 'L'] as Surface[]).map((s) => <li key={s} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border" style={surfaces[s] ? { background: CONDITION[surfaces[s]].color, borderColor: 'transparent' } : undefined} /><span className={surfaces[s] ? 'font-medium' : 'text-soft'}>{surfaceName(tooth, s)}</span></li>)}</ul>
        </div>
      </div>
      <Field label="ملاحظات الطبيب"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="تفاصيل تخص هذا السن" /></Field>
      <div className="flex gap-2"><Button className="flex-1" onClick={() => run(() => { saveTooth(patientId, tooth, { conditions: conditions.length ? conditions : ['sound'], surfaces, note: note.trim() }); onDone?.() }, `تم حفظ السن ${tooth}`)}>حفظ حالة السن</Button><Button variant="outline" icon={RotateCcw} aria-label="استرجاع آخر حفظ" onClick={() => { setC(rec?.conditions.filter((c) => c !== 'sound') ?? []); setS(rec?.surfaces ?? {}); setNote(rec?.note ?? '') }} /></div>
      {!!rec?.history.length && (
        <details className="rounded-[10px] bg-canvas px-3 py-2"><summary className="flex items-center gap-1.5 text-[13.5px] font-medium"><History size={15} />سجل السن ({rec.history.length})</summary>
          <ol className="mt-2 space-y-2 text-[13px]">{[...rec.history].reverse().map((h, i) => <li key={i} className="border-s-2 border-[#c3cfdb] ps-2.5"><b>{h.conditions.map((c) => CONDITION[c].label).join('، ')}</b><br /><span className="text-soft">{fmtStamp(h.at)}، {byId(db.employees, h.by)?.name ?? '—'}</span>{h.note && <p>{h.note}</p>}</li>)}</ol>
        </details>
      )}
    </div>
  )
}

export function Odontogram({ patientId, sidePanel = true }: { patientId: ID; sidePanel?: boolean }) {
  const db = useDB()
  const patient = byId(db.patients, patientId)
  const list = indexBy(db.teeth, 'patientId').get(patientId) ?? []
  const teeth = useMemo(() => new Map(list.map((t) => [t.tooth, t])), [list])
  const age = patient ? ageOf(patient.birthDate) : 30
  const [dentition, setD] = useState<Dentition>(patient?.birthDate && age < 7 ? 'primary' : list.some((t) => isPrimary(t.tooth)) && !list.some((t) => !isPrimary(t.tooth)) ? 'primary' : 'permanent')
  const [view, setView] = useState<'chart' | 'arch'>(() => (innerWidth < 768 ? 'arch' : 'chart'))
  const [sel, setSel] = useState<number | null>(null)
  const wide = sidePanel && innerWidth >= 1280
  const shown = list.filter((t) => isPrimary(t.tooth) === (dentition === 'primary'))
  const counts = shown.reduce<Partial<Record<ToothCondition, number>>>((m, t) => { for (const c of t.conditions) if (c !== 'sound') m[c] = (m[c] ?? 0) + 1; return m }, {})
  const other = list.length - shown.length
  return (
    <div className={cx(wide && 'grid grid-cols-[minmax(0,1fr)_330px] items-start gap-4')}>
      <div className="panel min-w-0 p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented label="نوع الأسنان" value={dentition} onChange={(v) => { setD(v); setSel(null) }} options={[['permanent', 'أسنان دائمة'], ['primary', 'أسنان لبنية']]} />
          <div className="flex items-center gap-2"><Segmented label="طريقة العرض" value={view} onChange={setView} options={[['chart', 'تفصيلي'], ['arch', 'قوس']]} />{patient && <Button size="sm" variant="outline" icon={Printer} onClick={() => printDoc(`مخطط أسنان ${patient.name}`, <ToothChartDoc patient={patient} teeth={teeth} dentition={dentition} />)}>طباعة</Button>}</div>
        </div>
        {view === 'chart' ? <ChartView teeth={teeth} dentition={dentition} selected={sel} onSelect={setSel} /> : <ArchView teeth={teeth} dentition={dentition} selected={sel} onSelect={setSel} />}
        <div className="mt-4 border-t pt-3"><Legend counts={counts} /></div>
        {other > 0 && <p className="mt-3 text-[13px] text-soft">يوجد {other} سن مسجل في {dentition === 'permanent' ? 'الأسنان اللبنية' : 'الأسنان الدائمة'}.</p>}
      </div>
      {wide ? (
        <aside className="panel sticky top-20 max-h-[calc(100dvh-96px)] overflow-y-auto p-4">
          {sel ? <ToothEditor patientId={patientId} tooth={sel} rec={teeth.get(sel)} /> : <SelectHint shown={shown} onSelect={setSel} />}
        </aside>
      ) : sel && <Modal title={`السن ${sel}`} size="sm" onClose={() => setSel(null)}><ToothEditor patientId={patientId} tooth={sel} rec={teeth.get(sel)} onDone={() => setSel(null)} /></Modal>}
    </div>
  )
}
const SelectHint = ({ shown, onSelect }: { shown: DentalToothCondition[]; onSelect: (t: number) => void }) => {
  const list = shown.filter((t) => t.conditions.some((c) => c !== 'sound')).sort((a, b) => a.tooth - b.tooth)
  return (
    <div>
      <h3 className="font-semibold">اختر سنًا لتسجيل حالته</h3>
      {list.length ? <ul className="mt-3 divide-y">{list.map((t) => <li key={t.id}><button type="button" onClick={() => onSelect(t.tooth)} className="flex w-full items-baseline gap-3 py-2 text-start hover:text-brand"><b className="tnum w-6">{t.tooth}</b><span className="text-[13.5px]">{t.conditions.map((c) => CONDITION[c].label).join('، ')}</span></button></li>)}</ul> : <Alert tone="green" className="mt-3">لا توجد حالات مسجلة، كل الأسنان معلّمة كسليمة.</Alert>}
    </div>
  )
}

/** اختيار عدة أسنان داخل النماذج */
export function TeethPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [open, setOpen] = useState(false)
  const [d, setD] = useState<Dentition>(value.some(isPrimary) ? 'primary' : 'permanent')
  const set = d === 'permanent' ? PERMANENT : PRIMARY
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="control tnum text-start">{value.length ? <bdi dir="ltr">{value.join(' ، ')}</bdi> : <span className="text-[#8290a2]">اختر الأسنان</span>}</button>
      {open && (
        <div className="mt-1.5 rounded-xl border bg-tint p-2.5">
          <div className="mb-2 flex items-center justify-between"><Segmented label="نوع الأسنان" value={d} onChange={setD} options={[['permanent', 'دائمة'], ['primary', 'لبنية']]} />{!!value.length && <Button size="sm" variant="ghost" onClick={() => onChange([])}>مسح</Button>}</div>
          {[set.upper, set.lower].map((r) => <div key={r[0]} dir="ltr" className="grid grid-cols-8 gap-1 py-1 sm:grid-cols-[repeat(16,minmax(0,1fr))]">{r.map((t) => { const on = value.includes(t); return <button type="button" key={t} aria-pressed={on} aria-label={`السن ${t}`} onClick={() => onChange(on ? value.filter((x) => x !== t) : [...value, t].sort((a, b) => a - b))} className={cx('tnum min-h-8.5 rounded-md border text-[12.5px]', on ? 'border-navy bg-navy text-white' : 'bg-white hover:border-brand')}>{t}</button> })}</div>)}
        </div>
      )}
    </div>
  )
}
