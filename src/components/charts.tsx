import type { ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compact, money } from '../lib/format'
import { cx } from './ui'

export const SERIES = { blue: '#1d6fb8', orange: '#d9822b', teal: '#0e9c93' }
export interface Serie { key: string; label: string; color: string }
interface P { data: Record<string, string | number>[]; series: Serie[]; height?: number; format?: (n: number) => string; axis?: (n: number) => string; label: string }

function Tip({ active, payload, label, series, format }: { active?: boolean; payload?: readonly { dataKey?: unknown; value?: unknown; payload?: Record<string, unknown> }[]; label?: unknown; series: Serie[]; format: (n: number) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div dir="rtl" className="rounded-lg border bg-white px-3 py-2 text-[13px] shadow-float">
      <p className="mb-1 text-soft">{String(payload[0].payload?.full ?? label)}</p>
      {series.map((s) => <p key={s.key} className="flex items-center gap-2"><span className="h-0.5 w-3" style={{ background: s.color }} /><b className="tnum">{format(Number(payload.find((p) => p.dataKey === s.key)?.value ?? 0))}</b>{series.length > 1 && <span className="text-soft">{s.label}</span>}</p>)}
    </div>
  )
}
/** عزل اتجاه النص العربي داخل محاور الرسم */
const rtl = (s: string) => `\u2067${s}\u2069`
const axisProps = { tick: { fill: '#53667d', fontSize: 12 }, tickLine: false, axisLine: false } as const
const ChartLegend = ({ series }: { series: Serie[] }) => series.length < 2 ? null : <div className="mb-2 flex gap-4 text-[13px] text-soft">{series.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: s.color }} />{s.label}</span>)}</div>

/** أعمدة زمنية؛ الأقدم على اليمين لتُقرأ مع اتجاه العربية */
export function Bars({ data, series, height = 240, format = money, axis = compact, label }: P) {
  return (
    <figure aria-label={label}><ChartLegend series={series} />
      <div dir="ltr" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e8edf3" />
            <XAxis dataKey="name" reversed tickFormatter={rtl} {...axisProps} interval="preserveStartEnd" minTickGap={14} />
            <YAxis orientation="right" {...axisProps} width={52} tickFormatter={(v: number) => rtl(axis(v))} tickCount={5} />
            <Tooltip cursor={{ fill: '#eef3f8' }} content={(p) => <Tip {...p} series={series} format={format} />} />
            {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={26} animationDuration={650} animationEasing="ease-out" />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
export function Trend({ data, series, height = 240, format = money, axis = compact, label }: P) {
  return (
    <figure aria-label={label}><ChartLegend series={series} />
      <div dir="ltr" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e8edf3" />
            <XAxis dataKey="name" reversed tickFormatter={rtl} {...axisProps} interval="preserveStartEnd" minTickGap={28} />
            <YAxis orientation="right" {...axisProps} width={52} tickFormatter={(v: number) => rtl(axis(v))} tickCount={5} />
            <Tooltip cursor={{ stroke: '#8fa3b8' }} content={(p) => <Tip {...p} series={series} format={format} />} />
            {series.map((s) => <Area key={s.key} dataKey={s.key} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={series.length > 1 ? 0 : 0.1} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} animationDuration={800} />)}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
/** ترتيب أفقي بقيم مكتوبة: يصلح للتوزيع والمقارنة بدل الدوائر */
export function Ranked({ rows, format = money, color = SERIES.blue, empty = 'لا توجد بيانات في هذه الفترة' }: { rows: { id: string; label: ReactNode; value: number; note?: string; onClick?: () => void }[]; format?: (n: number) => string; color?: string; empty?: string }) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  if (!rows.some((r) => r.value)) return <p className="py-6 text-center text-soft">{empty}</p>
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const inner = <><span className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate">{r.label}</span><span className="tnum shrink-0 font-semibold">{format(r.value)}{r.note && <span className="ms-2 text-[12.5px] font-normal text-faint">{r.note}</span>}</span></span><span className="mt-1.5 block h-2 rounded-e-none bg-[#edf2f7]"><span className="grow-x block h-full rounded-e-[4px]" style={{ width: `${Math.max(1, (r.value / max) * 100)}%`, background: r.value ? color : 'transparent' }} /></span></>
        return <li key={r.id}>{r.onClick ? <button type="button" onClick={r.onClick} className={cx('block w-full text-start hover:text-brand')}>{inner}</button> : inner}</li>
      })}
    </ul>
  )
}
