import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Bell, CalendarPlus, ChevronDown, Clock4, Download, LogIn, Menu, PanelRightClose, PanelRightOpen, Printer, RefreshCw, Search, UserPlus, X } from 'lucide-react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { canOpen, homeOf, navFor } from '../nav'
import { useCurrentUser, useDB } from '../store/db'
import { toast, useUI } from '../store/ui'
import { markRead, notices } from '../services/system'
import { openShifts } from '../services/billing'
import { openDialog } from '../dialogs/open'
import { applyUpdate, install, isIOS, usePWA } from '../pwa'
import { IS_PREVIEW } from '../lib/env'
import { shiftSummary } from '../lib/finance'
import { matches, money } from '../lib/format'
import { ROLE } from '../lib/status'
import { Mark } from './Mark'
import { Alert, Avatar, Button, Empty, IconButton, Modal, cx, DOT } from './ui'

function usePopover() {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const f = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false), k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', f); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('pointerdown', f); document.removeEventListener('keydown', k) }
  }, [open])
  return { open, setOpen, ref }
}

export async function askInstall() {
  if (await install()) toast('تم تثبيت التطبيق على جهازك')
  else if (isIOS) toast('من سفاري: زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية»', 'info')
}

/** مؤشر واحد ينزلق إلى العنصر النشط */
function usePill(ref: RefObject<HTMLElement | null>, deps: unknown[]) {
  const [style, set] = useState<CSSProperties>({ opacity: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const f = () => { const a = el.querySelector<HTMLElement>('a[aria-current=page]'); set(a ? { top: a.offsetTop, left: a.offsetLeft, width: a.offsetWidth, height: a.offsetHeight } : { opacity: 0 }) }
    f()
    const ro = new ResizeObserver(f)
    ro.observe(el)
    return () => ro.disconnect()
  }, deps)
  return style
}

function Sidebar({ mini, onNavigate }: { mini?: boolean; onNavigate?: () => void }) {
  const user = useCurrentUser(), { clinicName } = useDB().settings, ref = useRef<HTMLElement>(null), pill = usePill(ref, [useLocation().pathname, user.role, mini])
  return (
    <div className="flex h-full flex-col bg-navy text-white">
      <Link to={homeOf(user.role)} onClick={onNavigate} className="flex h-16 shrink-0 items-center gap-3 px-4"><Mark size={38} bare /><span className={cx('min-w-0', mini && 'hidden')}><b className="block text-[19px] leading-tight">نواجذ</b><span className="block truncate text-[12.5px] text-[#a9bfd8]">{clinicName}</span></span></Link>
      <nav ref={ref} aria-label="القائمة الرئيسية" className="relative flex-1 overflow-y-auto px-2.5 pb-4 [scrollbar-color:#2a4a72_transparent] [scrollbar-width:thin]">
        <span aria-hidden className="nav-pill" style={pill} />
        {navFor(user.role).map((g) => (
          <div key={g.group} className="mt-3">
            {mini ? <div className="mx-2 mb-2 h-px bg-white/12" /> : <p className="px-3 pb-1 text-[12.5px] text-[#8fa9c6]">{g.group}</p>}
            {g.items.map((i) => <NavLink key={i.to} to={i.to} end={i.to === '/'} onClick={onNavigate} title={mini ? i.label : undefined} aria-label={i.label} className={({ isActive }) => cx('group relative z-[1] flex min-h-10 items-center gap-3 rounded-xl px-3 transition-colors duration-300 focus-visible:outline-aqua', mini && 'justify-center', isActive ? 'font-semibold text-navy' : 'text-[#d5e1ee] hover:bg-white/10')}><i.icon size={19} strokeWidth={1.8} className="transition-transform duration-300 group-hover:scale-115 group-hover:-rotate-8" />{!mini && i.label}</NavLink>)}
          </div>
        ))}
      </nav>
    </div>
  )
}

function CommandSearch({ onClose }: { onClose: () => void }) {
  const db = useDB(), nav = useNavigate(), user = useCurrentUser(), [q, setQ] = useState(''), [hi, setHi] = useState(0)
  const results = useMemo(() => {
    const pages = navFor(user.role).flatMap((g) => g.items).filter((i) => matches(q, i.label)).map((i) => ({ k: i.to, t: i.label, s: 'صفحة', to: i.to }))
    if (!q.trim()) return pages.slice(0, 8)
    const pts = canOpen(user.role, '/patients') ? db.patients.filter((p) => matches(q, p.name, p.phone, p.phone2, p.number)).slice(0, 7).map((p) => ({ k: p.id, t: p.name, s: `${p.number}\u200F، ${p.phone}`, to: `/patients/${p.id}` })) : []
    const inv = canOpen(user.role, '/billing') ? db.invoices.filter((i) => matches(q, i.number)).slice(-4).map((i) => ({ k: i.id, t: i.number, s: 'فاتورة', to: `/billing/${i.id}` })) : []
    return [...pts, ...inv, ...pages.slice(0, 4)]
  }, [q, db, user.role])
  const go = (to: string) => { onClose(); nav(to) }
  return (
    <Modal title="بحث سريع" onClose={onClose}>
      <input autoFocus className="control" placeholder="اسم مريض، هاتف، رقم فاتورة، أو صفحة" aria-label="بحث" value={q} onChange={(e) => { setQ(e.target.value); setHi(0) }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setHi(Math.min(hi + 1, results.length - 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setHi(Math.max(0, hi - 1)) } if (e.key === 'Enter' && results[hi]) go(results[hi].to) }} />
      <ul className="mt-3 min-h-64">{results.map((r, i) => <li key={r.k}><button type="button" onClick={() => go(r.to)} onPointerEnter={() => setHi(i)} className={cx('flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-start', i === hi && 'bg-canvas')}><b className="font-medium">{r.t}</b><span className="tnum text-[13px] text-faint">{r.s}</span></button></li>)}{!results.length && <Empty title="لا توجد نتائج" body="جرّب جزءًا من الاسم أو آخر أرقام الهاتف" />}</ul>
    </Modal>
  )
}

function Notifications() {
  const db = useDB(), nav = useNavigate(), user = useCurrentUser(), pop = usePopover()
  const list = useMemo(() => notices(db), [db]).filter((n) => canOpen(user.role, n.link.split('?')[0])), unread = list.filter((n) => !db.readNotifications.includes(n.id))
  return (
    <div ref={pop.ref} className="relative">
      <IconButton icon={Bell} label={`التنبيهات${unread.length ? `، ${unread.length} غير مقروء` : ''}`} aria-expanded={pop.open} onClick={() => pop.setOpen(!pop.open)} />
      {!!unread.length && <span className="tnum pointer-events-none absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#c0392b] px-1 text-[11px] font-bold text-white">{unread.length}</span>}
      {pop.open && (
        <div className="absolute end-0 top-11 z-40 w-[min(370px,calc(100vw-24px))] animate-pop overflow-hidden rounded-2xl border bg-white shadow-float max-sm:fixed max-sm:inset-x-3 max-sm:top-15 max-sm:w-auto">
          <div className="flex items-center justify-between border-b px-4 py-2.5"><b>التنبيهات</b>{!!unread.length && <Button size="sm" variant="ghost" onClick={() => markRead(list.map((n) => n.id))}>تعليم الكل كمقروء</Button>}</div>
          <ul className="max-h-[60dvh] overflow-y-auto">{list.map((n) => <li key={n.id}><button type="button" onClick={() => { markRead([n.id]); pop.setOpen(false); nav(n.link) }} className={cx('flex w-full gap-3 border-b px-4 py-3 text-start hover:bg-tint', unread.includes(n) ? '' : 'opacity-60')}><span className="mt-2 size-2 shrink-0 rounded-full" style={{ background: DOT[n.tone] }} /><span><b className="block font-semibold">{n.title}</b><span className="text-[13.5px] text-soft">{n.body}</span></span></button></li>)}</ul>
          {!list.length && <Empty icon={Bell} title="لا توجد تنبيهات" body="ستظهر هنا نواقص المخزون وفروق الورديات وتأخيرات المعامل" />}
        </div>
      )}
    </div>
  )
}

export function PrintHost() {
  const p = useUI((s) => s.print)
  if (!p) return null
  const close = () => useUI.setState({ print: null })
  const go = () => { if (IS_PREVIEW) return toast('الطباعة غير متاحة في نسخة المعاينة، وتعمل في التطبيق نفسه', 'info'); const t = document.title; document.title = p.title; window.print(); document.title = t }
  return <>
    <Modal size="lg" title="معاينة الطباعة" sub={p.title} onClose={close} footer={<><Button variant="outline" onClick={close}>إغلاق</Button><Button icon={Printer} onClick={go}>طباعة أو حفظ PDF</Button></>}><div className="scroller rounded-lg border p-5"><div className="min-w-[560px]">{p.node}</div></div></Modal>
    {createPortal(p.node, document.getElementById('print-root') as HTMLElement)}
  </>
}

const Skeleton = () => <div aria-busy="true" aria-label="جارٍ التحميل" className="animate-pulse space-y-4"><div className="h-8 w-48 rounded-lg bg-[#dfe7ef]" /><div className="h-24 rounded-2xl bg-[#e6ecf3]" /><div className="h-72 rounded-2xl bg-[#e6ecf3]" /></div>

export function Layout({ children }: { children: ReactNode }) {
  const db = useDB(), user = useCurrentUser(), loc = useLocation(), nav = useNavigate(), pwa = usePWA(), pop = usePopover()
  const [mini, setMini] = useState(false), [drawer, setDrawer] = useState(false), [search, setSearch] = useState(false)
  const main = useRef<HTMLElement>(null), tabs = useRef<HTMLElement>(null), tabPill = usePill(tabs, [loc.pathname, user.role])
  useEffect(() => { scrollTo(0, 0) }, [loc.pathname])
  useEffect(() => { document.documentElement.classList.toggle('no-motion', db.settings.prefs.reduceMotion) }, [db.settings.prefs.reduceMotion])
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); setSearch(true) } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  const shift = openShifts(db)[0], allowed = canOpen(user.role, loc.pathname), items = navFor(user.role).flatMap((g) => g.items), quick = items.slice(0, 4)
  return (
    <div className={cx('min-h-dvh', db.settings.prefs.density === 'compact' && 'compact')}>
      <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus() }} className="fixed start-4 -top-20 z-[80] rounded-lg bg-white px-4 py-2 shadow-float focus:top-3">تخطَّ إلى المحتوى</a>
      <aside className={cx('fixed inset-y-0 start-0 z-30 hidden transition-[width] duration-200 lg:block', mini ? 'w-19' : 'w-60')}><Sidebar mini={mini} /></aside>
      {drawer && <div className="overlay fixed inset-0 z-50 lg:hidden"><button type="button" aria-label="إغلاق القائمة" onClick={() => setDrawer(false)} className="absolute inset-0 animate-in bg-[#081a31]/55" /><div className="absolute inset-y-0 start-0 w-68 animate-in"><Sidebar onNavigate={() => setDrawer(false)} /><IconButton icon={X} label="إغلاق القائمة" onClick={() => setDrawer(false)} className="absolute end-2 top-3.5 text-white hover:bg-white/10 hover:text-white" /></div></div>}

      <div className={cx('transition-[margin] duration-200', mini ? 'lg:ms-19' : 'lg:ms-60')}>
        <header className="sticky top-0 z-20 flex h-15 items-center gap-1.5 border-b bg-white/95 px-3 backdrop-blur sm:px-5">
          <IconButton icon={Menu} label="فتح القائمة" className="lg:hidden" onClick={() => setDrawer(true)} />
          <IconButton icon={mini ? PanelRightOpen : PanelRightClose} label={mini ? 'توسيع القائمة' : 'طي القائمة'} className="max-lg:hidden" onClick={() => setMini(!mini)} />
          <button type="button" onClick={() => setSearch(true)} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] bg-canvas px-3 text-start text-soft hover:bg-[#e8eef5] sm:max-w-sm"><Search size={17} className="shrink-0" /><span className="truncate">ابحث عن مريض أو فاتورة</span><kbd dir="ltr" className="ms-auto hidden rounded border bg-white px-1.5 text-[11.5px] sm:block">Ctrl K</kbd></button>
          <div className="ms-auto flex items-center gap-1">
            {canOpen(user.role, '/shifts') && (shift ? <Link to={`/shifts/${shift.id}`} className="hidden min-h-9 items-center gap-2 rounded-lg px-2.5 text-[13.5px] hover:bg-canvas md:flex"><span className="size-2 rounded-full bg-[#0e9c93]" />الدرج <b className="tnum">{money(shiftSummary(db, shift).expected)}</b></Link> : <Button size="sm" variant="outline" icon={Clock4} className="max-sm:hidden" onClick={() => openDialog('openShift', {})}>فتح وردية</Button>)}
            {(pwa.canInstall || (isIOS && !pwa.installed && !IS_PREVIEW)) && <Button size="sm" variant="teal" icon={Download} onClick={askInstall}><span className="max-sm:sr-only">تثبيت التطبيق</span></Button>}
            {canOpen(user.role, '/reception') && <span className="hidden xl:contents"><Button size="sm" variant="outline" icon={UserPlus} onClick={() => openDialog('patient', {})}>مريض</Button><Button size="sm" icon={CalendarPlus} onClick={() => openDialog('appointment', {})}>موعد</Button></span>}
            <Notifications />
            <div ref={pop.ref} className="relative">
              <button type="button" aria-expanded={pop.open} aria-label="قائمة الحساب" onClick={() => pop.setOpen(!pop.open)} className="flex min-h-10 items-center gap-2 rounded-[10px] p-1 hover:bg-canvas"><Avatar name={user.name} size={34} /><span className="hidden text-start leading-tight xl:block"><b className="block text-[13.5px]">{user.name}</b><span className="text-[12px] text-soft">{ROLE[user.role]}</span></span><ChevronDown size={15} className="text-faint max-sm:hidden" /></button>
              {pop.open && <div className="absolute end-0 top-12 z-40 w-60 animate-pop rounded-2xl border bg-white p-1.5 shadow-float"><div className="border-b px-3 py-2"><b>{user.name}</b><p className="text-[13px] text-soft">{ROLE[user.role]}</p></div>
                {([['تبديل المستخدم', LogIn, () => openDialog('user', {})], ['تفضيلات العرض', RefreshCw, () => nav('/settings?tab=prefs')]] as const).filter((x) => x[0] !== 'تفضيلات العرض' || canOpen(user.role, '/settings')).map(([l, I, f]) => <button type="button" key={l} onClick={() => { pop.setOpen(false); f() }} className="mt-1 flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-start hover:bg-canvas"><I size={17} className="text-soft" />{l}</button>)}</div>}
            </div>
          </div>
        </header>
        {pwa.update && <div className="flex flex-wrap items-center justify-center gap-3 bg-navy-2 px-4 py-2 text-[14px] text-white">يتوفر إصدار أحدث من التطبيق.<Button size="sm" variant="outline" onClick={applyUpdate}>تحديث الآن</Button></div>}
        {!pwa.online && <Alert tone="blue" className="justify-center rounded-none">أنت غير متصل بالإنترنت. التطبيق يعمل كالمعتاد لأن بياناته محفوظة على هذا الجهاز.</Alert>}
        <main ref={main} id="main" tabIndex={-1} className="mx-auto max-w-[1480px] p-4 pb-28 outline-none sm:p-6 lg:pb-10">
          {allowed ? <Suspense fallback={<Skeleton />}><div key={loc.pathname} className="page">{children}</div></Suspense> : <Empty title={`هذه الصفحة غير متاحة لدور «${ROLE[user.role]}»`} body="بدّل المستخدم لعرضها." action={<div className="flex gap-2"><Button onClick={() => openDialog('user', {})}>تبديل المستخدم</Button><Button variant="outline" onClick={() => nav(homeOf(user.role))}>الرجوع للبداية</Button></div>} />}
        </main>
      </div>

      <nav ref={tabs} aria-label="تنقل سريع" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <span aria-hidden className="tab-pill" style={{ left: tabPill.left, width: tabPill.width, opacity: tabPill.opacity }} />
        {quick.map((i) => <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => cx('flex min-h-15 flex-col items-center justify-center gap-0.5 text-[12px] transition-colors [&>svg]:transition-transform [&>svg]:duration-300 active:[&>svg]:scale-80', isActive ? 'font-semibold text-teal [&>svg]:-translate-y-0.5' : 'text-soft')}><i.icon size={21} strokeWidth={1.8} />{i.label}</NavLink>)}
        <button type="button" onClick={() => setDrawer(true)} className="flex min-h-15 flex-col items-center justify-center gap-0.5 text-[12px] text-soft"><Menu size={21} />المزيد</button>
      </nav>
      {search && <CommandSearch onClose={() => setSearch(false)} />}
    </div>
  )
}
