import * as Dialog from '@radix-ui/react-dialog'
import { AlertTriangle, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Inbox, Info, Plus, Search, X } from 'lucide-react'
import type { ButtonHTMLAttributes, ComponentType, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { addDays, addMonths, fmtShort, matches, num, today } from '../lib/format'
import type { Range } from '../lib/finance'
import type { Tone } from '../lib/status'
import { useUI } from '../store/ui'

export type Icon = ComponentType<{ size?: number | string; className?: string; strokeWidth?: number | string }>
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ─── أزرار ───
const BTN = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  teal: 'bg-teal text-white hover:bg-[#09665f]',
  outline: 'border border-[#cbd5e1] bg-white text-ink hover:bg-tint hover:border-[#94a3b8]',
  ghost: 'text-soft hover:bg-canvas hover:text-ink',
  danger: 'bg-[#b42318] text-white hover:bg-[#912018]',
  softDanger: 'text-[#b42318] hover:bg-[#fdeceb]',
}
export function Button({ variant = 'primary', size = 'md', icon: I, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BTN; size?: 'sm' | 'md'; icon?: Icon }) {
  return (
    <button type="button" {...p} className={cx('inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[9px] font-medium whitespace-nowrap transition-colors active:translate-y-px disabled:opacity-50', size === 'sm' ? 'min-h-8.5 px-2.5 text-[13px]' : 'min-h-10 px-3.5', BTN[variant], className)}>
      {I && <I size={size === 'sm' ? 15 : 17} />}{children}
    </button>
  )
}
export function IconButton({ icon: I, label, className, tone, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: Icon; label: string; tone?: 'danger' }) {
  return (
    <button type="button" title={label} aria-label={label} {...p} className={cx('inline-grid size-9 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-40', tone === 'danger' ? 'text-[#b42318] hover:bg-[#fdeceb]' : 'text-soft hover:bg-canvas hover:text-ink', className)}>
      <I size={17} />
    </button>
  )
}

// ─── حقول ───
export function Field({ label, error, hint, required, children, className }: { label: string; error?: string; hint?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block min-w-0 cursor-default', className)}>
      <span className="mb-1 block text-[13px] font-medium text-soft">{label}{required && <span className="text-[#b42318]"> *</span>}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-[12.5px] text-[#b42318]">{error}</span> : hint ? <span className="mt-1 block text-[12.5px] text-faint">{hint}</span> : null}
    </label>
  )
}
export const Input = ({ className, invalid, ...p }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) => <input {...p} aria-invalid={invalid || undefined} className={cx('control', className)} />
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={cx('control resize-y', className)} />
export function Select({ options, placeholder, invalid, className, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { options: readonly (readonly [string, string])[]; placeholder?: string; invalid?: boolean }) {
  return (
    <select {...p} aria-invalid={invalid || undefined} className={cx('control', className)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}
export function NumberInput({ value, onValue, suffix, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { value: number | ''; onValue: (n: number | '') => void; suffix?: string; invalid?: boolean }) {
  const { invalid, className, ...rest } = p
  return (
    <span className="relative block">
      <input type="number" inputMode="decimal" min={0} step="any" {...rest} aria-invalid={invalid || undefined} value={value} onChange={(e) => onValue(e.target.value === '' ? '' : Number(e.target.value))} onWheel={(e) => e.currentTarget.blur()} className={cx('control tnum', suffix && 'pe-12', className)} />
      {suffix && <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[13px] text-faint">{suffix}</span>}
    </span>
  )
}
export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <span className={cx('relative block', className)}>
      <Search size={17} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-faint" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="control ps-9.5" />
    </span>
  )
}
export function Check2({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <label className={cx('inline-flex items-center gap-2', disabled && 'opacity-50')}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-4.5 shrink-0 accent-brand" />
      <span>{label}</span>
    </label>
  )
}
export function TagInput({ value, onChange, suggestions, placeholder }: { value: string[]; onChange: (v: string[]) => void; suggestions: string[]; placeholder: string }) {
  const [t, setT] = useState('')
  const add = (s: string) => { const v = s.trim(); if (v && !value.includes(v)) onChange([...value, v]); setT('') }
  return (
    <div>
      <div className="flex gap-2">
        <input value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(t) } }} placeholder={placeholder} aria-label={placeholder} className="control" />
        <Button variant="outline" icon={Plus} onClick={() => add(t)} aria-label="إضافة" />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {value.map((v) => <button type="button" key={v} onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`إزالة ${v}`} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-navy px-3 text-[13px] text-white">{v}<X size={13} /></button>)}
        {suggestions.filter((s) => !value.includes(s)).map((s) => <button type="button" key={s} onClick={() => add(s)} className="min-h-8 rounded-full border border-dashed border-[#a9b8c9] px-3 text-[13px] text-soft hover:border-brand hover:text-brand">{s}</button>)}
      </div>
    </div>
  )
}
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; label: string }) {
  return (
    <div role="group" aria-label={label} className="scroller inline-flex max-w-full rounded-[10px] bg-[#e6ecf3] p-0.75">
      {options.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)} className={cx('min-h-8.5 shrink-0 rounded-lg px-3 text-[13.5px] whitespace-nowrap transition-colors', v === value ? 'bg-white font-semibold text-ink shadow-sm' : 'text-soft hover:text-ink')}>{l}</button>)}
    </div>
  )
}
export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string, number?])[] }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [value])
  return (
    <div ref={ref} role="tablist" className="scroller flex border-b [scrollbar-width:none]">
      {options.map(([v, l, c]) => (
        <button type="button" role="tab" key={v} aria-selected={v === value} onClick={() => onChange(v)} className={cx('-mb-px min-h-11 shrink-0 border-b-2 px-3.5 text-[14px] whitespace-nowrap transition-colors', v === value ? 'border-teal font-semibold text-ink' : 'border-transparent text-soft hover:text-ink')}>
          {l}{!!c && <span className="tnum ms-1.5 rounded-full bg-canvas px-1.5 text-[12px] text-soft">{c}</span>}
        </button>
      ))}
    </div>
  )
}

// ─── عرض ───
export const TONE: Record<Tone, string> = {
  blue: 'bg-[#e6f0fa] text-[#17508c]', teal: 'bg-[#dcf4f1] text-[#0a625d]', amber: 'bg-[#fdf0d9] text-[#8a5205]', green: 'bg-[#e2f4e7] text-[#1d6636]',
  red: 'bg-[#fce8e6] text-[#a32016]', gray: 'bg-[#e9eef3] text-[#4b5d72]', violet: 'bg-[#efe9fa] text-[#5b36a0]',
}
export const DOT: Record<Tone, string> = { blue: '#1d6fb8', teal: '#0e9c93', amber: '#d98a16', green: '#2e9e52', red: '#d0342c', gray: '#8b9bad', violet: '#7a55c4' }
export const Badge = ({ meta, className }: { meta: { label: string; tone: Tone }; className?: string }) => (
  <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12.5px] font-medium whitespace-nowrap', TONE[meta.tone], className)}>
    <span className="size-1.5 rounded-full" style={{ background: DOT[meta.tone] }} />{meta.label}
  </span>
)
export const Avatar = ({ name, size = 36, className }: { name: string; size?: number; className?: string }) => {
  const parts = name.replace(/^د\.\s*/, '').split(' ')
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 4
  return <span aria-hidden className={cx('inline-grid shrink-0 place-items-center rounded-full font-semibold', ['bg-[#dceaf7] text-[#17508c]', 'bg-[#d6f1ee] text-[#0a625d]', 'bg-[#e4e8f5] text-[#3c4a86]', 'bg-[#e3edf0] text-[#315566]'][hue], className)} style={{ width: size, height: size, fontSize: size * 0.38 }}>{parts[0]?.[0]}{parts.length > 1 ? `\u200C${parts.at(-1)?.replace(/^ال/, '')[0]}` : ''}</span>
}
export function Panel({ title, action, children, className, flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx('panel min-w-0', className)}>
      {title && <header className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-2"><h2 className="text-[15.5px] font-semibold">{title}</h2>{action}</header>}
      <div className={cx(!flush && 'p-4', !flush && !!title && 'pt-1')}>{children}</div>
    </section>
  )
}
export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><h1 className="text-[23px] leading-tight font-bold">{title}</h1>{sub && <p className="mt-1 text-soft">{sub}</p>}</div>
      {children && <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}
const still = () => document.documentElement.classList.contains('no-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches
/** يعدّ الرقم صعودًا حتى قيمته، ويتحرك من القيمة القديمة للجديدة عند أي تحديث */
export function Roll({ children }: { children: ReactNode }) {
  const m = typeof children === 'string' ? /^([^\d]*)([\d,]+(?:\.\d+)?)([^\d]*)$/.exec(children) : null
  const target = m ? Number(m[2].replace(/,/g, '')) : 0, [v, setV] = useState(() => (m && !still() ? 0 : target)), cur = useRef(v)
  useEffect(() => {
    const from = cur.current
    if (!m || from === target || still()) { cur.current = target; setV(target); return }
    let raf = 0
    const t0 = performance.now(), step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 750)), x = k === 1 ? target : from + (target - from) * (1 - (1 - k) ** 4); cur.current = x; setV(x); if (k < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target])
  return m ? <>{`${m[1]}${num(v === target ? target : Math.round(v))}${m[3]}`}</> : <>{children}</>
}
/** شريط أرقام واحد بفواصل رفيعة بدل بطاقات متكررة */
export function Stats({ items, cols = 4 }: { items: { label: string; value: ReactNode; note?: ReactNode; tone?: Tone; onClick?: () => void }[]; cols?: 2 | 3 | 4 | 5 }) {
  const lg = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' }[cols]
  return (
    <div className={cx('panel grid grid-cols-2 gap-px overflow-hidden bg-line', lg, items.length % 2 === 1 && 'max-lg:[&>*:last-child]:col-span-2')}>
      {items.map((s) => {
        const inner = <>
          <span className="flex items-center gap-1.5 text-[13px] text-soft">{s.tone && <span className="size-2 shrink-0 rounded-full" style={{ background: DOT[s.tone] }} />}{s.label}</span>
          <span className="mt-1 block text-[19px] leading-snug font-bold sm:text-[23px]"><Roll>{s.value}</Roll></span>
          {s.note && <span className="mt-0.5 block text-[12.5px] text-faint">{s.note}</span>}
        </>
        return s.onClick ? <button type="button" key={s.label} onClick={s.onClick} className="bg-white p-3.5 text-start transition-colors hover:bg-tint sm:p-4">{inner}</button> : <div key={s.label} className="bg-white p-3.5 sm:p-4">{inner}</div>
      })}
    </div>
  )
}
export function Empty({ title, body, action, icon: I = Inbox }: { title: string; body?: string; action?: ReactNode; icon?: Icon }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-canvas text-faint"><I size={22} /></span>
      <p className="font-semibold">{title}</p>{body && <p className="mt-1 max-w-sm text-[13.5px] text-soft">{body}</p>}{action && <div className="mt-4">{action}</div>}
    </div>
  )
}
export const Alert = ({ tone = 'amber', children, className }: { tone?: 'amber' | 'red' | 'blue' | 'green'; children: ReactNode; className?: string }) => {
  const I = tone === 'green' ? CheckCircle2 : tone === 'blue' ? Info : AlertTriangle
  return <div role={tone === 'red' ? 'alert' : undefined} className={cx('flex gap-2.5 rounded-[10px] px-3.5 py-2.5 text-[13.5px]', TONE[tone], className)}><I size={18} className="mt-0.5 shrink-0" /><div className="min-w-0 flex-1">{children}</div></div>
}
export const Progress = ({ value, label }: { value: number; label: string }) => (
  <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 overflow-hidden rounded-full bg-[#e3eaf1]"><div className="h-full rounded-full bg-[#0e9c93] transition-[width] duration-500" style={{ width: `${value}%` }} /></div>
)
export const Dl = ({ rows, className }: { rows: (readonly [string, ReactNode] | null | false | undefined | '')[]; className?: string }) => (
  <dl className={cx('divide-y', className)}>{rows.map((r) => r && <div key={r[0]} className="flex items-baseline justify-between gap-4 py-2"><dt className="shrink-0 text-[13.5px] text-soft">{r[0]}</dt><dd className="min-w-0 text-end font-medium break-words">{r[1]}</dd></div>)}</dl>
)

// ─── النوافذ ───
export function Modal({ title, sub, onClose, children, footer, size = 'md' }: { title: string; sub?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay fixed inset-0 z-50 animate-in bg-[#081a31]/55" />
        <Dialog.Content dir="rtl" aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => { if (document.activeElement?.getAttribute('aria-expanded') === 'true') e.preventDefault() }} className={cx('overlay fixed z-50 flex max-h-[92dvh] flex-col bg-white shadow-float outline-none max-sm:inset-x-0 max-sm:bottom-0 max-sm:animate-sheet max-sm:rounded-t-[20px] sm:top-1/2 sm:left-1/2 sm:w-[calc(100vw-48px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:animate-pop sm:rounded-[18px]', { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl' }[size])}>
          <header className="flex items-start justify-between gap-3 border-b px-5 py-3.5">
            <div className="min-w-0"><Dialog.Title className="text-[17px] font-bold">{title}</Dialog.Title>{sub && <p className="text-[13.5px] text-soft">{sub}</p>}</div>
            <Dialog.Close asChild><IconButton icon={X} label="إغلاق" className="-me-1.5" /></Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
          {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t bg-tint px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:rounded-b-[18px]">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
/** نموذج داخل نافذة: زر الحفظ يرسل النموذج و Enter يعمل */
export function FormModal({ onSubmit, submit, extra, children, onClose, ...p }: { title: string; sub?: string; onClose: () => void; onSubmit: () => void; submit: string; extra?: ReactNode; children: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const id = useId()
  return (
    <Modal {...p} onClose={onClose} footer={<>{extra && <div className="me-auto">{extra}</div>}<Button variant="outline" onClick={onClose}>إلغاء</Button><Button type="submit" form={id}>{submit}</Button></>}>
      <form id={id} noValidate onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); onSubmit() }} className="space-y-4">{children}</form>
    </Modal>
  )
}
export const Row = ({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) => <div className={cx('grid gap-3.5', { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[cols])}>{children}</div>

export function ConfirmHost() {
  const c = useUI((s) => s.confirm)
  if (!c) return null
  const done = (ok: boolean) => { useUI.setState({ confirm: null }); c.resolve(ok) }
  return (
    <Modal size="sm" title={c.title} onClose={() => done(false)} footer={<><Button variant="outline" onClick={() => done(false)}>تراجع</Button><Button variant={c.danger ? 'danger' : 'primary'} onClick={() => done(true)}>{c.confirm}</Button></>}>
      <div className="text-soft">{c.body ?? 'لا يمكن التراجع عن هذه الخطوة.'}</div>
    </Modal>
  )
}
export function Toasts() {
  const list = useUI((s) => s.toasts)
  return (
    <div aria-live="polite" className="overlay pointer-events-none fixed inset-x-4 bottom-20 z-[70] flex flex-col items-center gap-2 lg:bottom-6">
      {list.map((t) => (
        <div key={t.id} className="pointer-events-auto flex max-w-md animate-sheet items-start gap-2.5 rounded-xl border border-white/20 bg-navy-2 px-4 py-3 text-[14px] text-white shadow-float">
          {t.tone === 'success' ? <Check size={18} className="mt-0.5 shrink-0 text-aqua" /> : t.tone === 'error' ? <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#ffb4a8]" /> : <Info size={18} className="mt-0.5 shrink-0 text-[#9cc6f2]" />}{t.text}
        </div>
      ))}
    </div>
  )
}

// ─── الجداول ───
export interface Column<T> { key: string; header: string; cell: (r: T) => ReactNode; sort?: (r: T) => string | number; end?: boolean; hide?: 'card' | 'table'; className?: string }
export function DataTable<T extends { id: string }>({ rows, columns, onRow, empty, pageSize = 12, sort: s0, actions, foot }: {
  rows: readonly T[]; columns: Column<T>[]; onRow?: (r: T) => void; empty: ReactNode; pageSize?: number; sort?: [string, 'asc' | 'desc']; actions?: (r: T) => ReactNode; foot?: ReactNode
}) {
  const [sort, setSort] = useState(s0)
  const [page, setPage] = useState(0)
  const sorted = useMemo(() => {
    const f = columns.find((c) => c.key === sort?.[0])?.sort
    if (!f || !sort) return rows
    const k = sort[1] === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar')) * k })
    // الأعمدة تُعاد مع كل رسم؛ الترتيب يعتمد على الصفوف والمفتاح فقط
  }, [rows, sort])
  const pages = Math.max(1, Math.ceil(rows.length / pageSize)), p = Math.min(page, pages - 1)
  const view = sorted.slice(p * pageSize, (p + 1) * pageSize)
  if (!rows.length) return <>{empty}</>
  const [first, ...rest] = columns.filter((c) => c.hide !== 'card')
  return (
    <>
      <div className="scroller hidden md:block">
        <table className="w-full border-collapse">
          <thead><tr className="border-y bg-tint text-[13px] text-soft">
            {columns.filter((c) => c.hide !== 'table').map((c) => (
              <th key={c.key} scope="col" aria-sort={sort?.[0] === c.key ? (sort[1] === 'asc' ? 'ascending' : 'descending') : undefined} className={cx('cell font-medium whitespace-nowrap', c.end && 'text-end')}>
                {c.sort ? <button type="button" onClick={() => { setSort([c.key, sort?.[0] === c.key && sort[1] === 'desc' ? 'asc' : 'desc']); setPage(0) }} className="inline-flex items-center gap-1 hover:text-ink">{c.header}{sort?.[0] === c.key ? (sort[1] === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronDown size={14} className="opacity-25" />}</button> : c.header}
              </th>
            ))}
            {actions && <th className="cell"><span className="sr-only">إجراءات</span></th>}
          </tr></thead>
          <tbody>
            {view.map((r) => (
              <tr key={r.id} onClick={onRow && (() => onRow(r))} tabIndex={onRow ? 0 : undefined} onKeyDown={onRow && ((e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r) })} className={cx('border-b last:border-b-0', onRow && 'cursor-pointer hover:bg-tint')}>
                {columns.filter((c) => c.hide !== 'table').map((c) => <td key={c.key} className={cx('cell', c.end && 'tnum text-end whitespace-nowrap', c.className)}>{c.cell(r)}</td>)}
                {actions && <td className="cell w-px" onClick={(e) => e.stopPropagation()}><div className="flex justify-end">{actions(r)}</div></td>}
              </tr>
            ))}
          </tbody>
          {foot && <tfoot className="border-t-2 bg-tint font-semibold">{foot}</tfoot>}
        </table>
      </div>
      <ul className="divide-y border-t md:hidden">
        {view.map((r) => (
          <li key={r.id} className="px-4 py-3">
            <div onClick={onRow && (() => onRow(r))} className={cx(onRow && 'cursor-pointer')}>
              <div className="font-medium">{first.cell(r)}</div>
              <dl className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5">{rest.map((c) => <div key={c.key} className="min-w-0"><dt className="text-[12px] text-faint">{c.header}</dt><dd className="text-[13.5px] break-words">{c.cell(r)}</dd></div>)}</dl>
            </div>
            {actions && <div className="mt-2 -mb-1 flex justify-end">{actions(r)}</div>}
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <nav aria-label="الصفحات" className="flex items-center justify-between gap-2 border-t px-4 py-2 text-[13px] text-soft">
          <span className="tnum">{num(p * pageSize + 1)}–{num(Math.min(rows.length, (p + 1) * pageSize))} من {num(rows.length)}</span>
          <div className="flex items-center gap-1"><IconButton icon={ChevronRight} label="الصفحة السابقة" disabled={p === 0} onClick={() => setPage(p - 1)} /><span className="tnum">{p + 1} / {pages}</span><IconButton icon={ChevronLeft} label="الصفحة التالية" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} /></div>
        </nav>
      )}
    </>
  )
}
export const FilterBar = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-2 p-3 [&>.control]:w-auto [&>.control]:max-sm:flex-1">{children}</div>

// ─── الفترة الزمنية ───
export type Preset = 'today' | '7' | '30' | 'month' | 'year' | 'custom'
export const presetRange = (p: Preset): Range => {
  const T = today()
  if (p === '7') return { from: addDays(T, -6), to: T }
  if (p === '30') return { from: addDays(T, -29), to: T }
  if (p === 'month') return { from: `${T.slice(0, 7)}-01`, to: T }
  if (p === 'year') return { from: `${T.slice(0, 4)}-01-01`, to: T }
  return { from: T, to: T }
}
export const useRange = (init: Preset) => { const [preset, setPreset] = useState<Preset>(init); const [range, setRange] = useState<Range>(() => presetRange(init)); return { preset, range, set: (p: Preset, r?: Range) => { setPreset(p); setRange(r ?? presetRange(p)) } } }
export function RangePicker({ state, presets = ['today', '7', '30', 'month', 'year', 'custom'] }: { state: ReturnType<typeof useRange>; presets?: Preset[] }) {
  const L: Record<Preset, string> = { today: 'اليوم', 7: '7 أيام', 30: '30 يومًا', month: 'هذا الشهر', year: 'هذا العام', custom: 'فترة محددة' }
  const { preset, range, set } = state
  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <Segmented label="الفترة" value={preset} onChange={(p) => set(p, p === 'custom' ? range : undefined)} options={presets.map((p) => [p, L[p]] as const)} />
      {preset === 'custom' && <span className="flex items-center gap-1.5"><input type="date" aria-label="من" className="control w-auto" value={range.from} max={range.to} onChange={(e) => e.target.value && set('custom', { from: e.target.value, to: e.target.value > range.to ? e.target.value : range.to })} /><span className="text-soft">إلى</span><input type="date" aria-label="إلى" className="control w-auto" value={range.to} min={range.from} onChange={(e) => e.target.value && set('custom', { ...range, to: e.target.value })} /></span>}
    </div>
  )
}
export const rangeText = (r: Range) => (r.from === r.to ? fmtShort(r.from) : `من ${fmtShort(r.from)} إلى ${fmtShort(r.to)}`)
export const prevRange = (r: Range): Range => { const n = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 864e5) + 1; return { from: addDays(r.from, -n), to: addDays(r.from, -1) } }
export { addMonths }

/** اختيار من قائمة طويلة بالبحث */
export function Combo<T extends { id: string }>({ items, value, onChange, label, text, sub, placeholder, invalid, footer, disabled }: {
  items: readonly T[]; value: string; onChange: (id: string) => void; label: (x: T) => string; text: (x: T) => string; sub?: (x: T) => string; placeholder: string; invalid?: boolean; footer?: (q: string) => ReactNode; disabled?: boolean
}) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), [hi, setHi] = useState(0)
  const box = useRef<HTMLDivElement>(null), listId = useId()
  const cur = items.find((i) => i.id === value)
  const list = useMemo(() => (open ? items.filter((i) => matches(q, text(i))).slice(0, 30) : []), [open, q, items])
  useEffect(() => {
    if (!open) return
    const f = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', f)
    return () => document.removeEventListener('pointerdown', f)
  }, [open])
  const choose = (id: string) => { onChange(id); setOpen(false); setQ('') }
  return (
    <div ref={box} className="relative">
      <input role="combobox" aria-expanded={open} aria-controls={listId} aria-invalid={invalid || undefined} disabled={disabled} className="control" placeholder={placeholder} autoComplete="off"
        value={open ? q : cur ? label(cur) : ''} onFocus={() => { setOpen(true); setQ(''); setHi(0) }} onClick={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi(Math.min(hi + 1, list.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi(Math.max(hi - 1, 0)) }
          if (e.key === 'Enter' && open) { e.preventDefault(); if (list[hi]) choose(list[hi].id) }
          if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }
          if (e.key === 'Tab') setOpen(false)
        }} />
      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border bg-white p-1 shadow-float">
          <ul id={listId} role="listbox">
            {list.map((i, n) => <li key={i.id} role="option" aria-selected={i.id === value}><button type="button" tabIndex={-1} onClick={(e) => { e.preventDefault(); choose(i.id) }} onPointerEnter={() => setHi(n)} className={cx('block w-full rounded-lg px-3 py-2 text-start', n === hi && 'bg-canvas')}><span className="block font-medium">{label(i)}</span>{sub && <span className="block text-[12.5px] text-faint">{sub(i)}</span>}</button></li>)}
            {!list.length && <li className="px-3 py-3 text-[13.5px] text-soft">لا توجد نتائج مطابقة</li>}
          </ul>
          {footer?.(q)}
        </div>
      )}
    </div>
  )
}
