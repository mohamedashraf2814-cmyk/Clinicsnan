import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Copy, Download, FileDown, FileUp, ImagePlus, Plus, RotateCcw, Smartphone, Trash2 } from 'lucide-react'
import type { ClinicSettings, DB } from '../types'
import { Alert, Button, Check2, Dl, Field, IconButton, Input, NumberInput, PageHeader, Panel, Row, Segmented, Select, Tabs, Textarea, cx } from '../components/ui'
import { askInstall } from '../components/Layout'
import { Mark } from '../components/Mark'
import { loadDemo, replaceDB, resetAll, useDB, useStore } from '../store/db'
import { confirmDialog, run, toast } from '../store/ui'
import { saveSettings } from '../services/system'
import { isIOS, usePWA } from '../pwa'
import { IS_PREVIEW } from '../lib/env'
import { download, readAttachment } from '../lib/files'
import { parseBackup } from '../lib/importer'
import { storage } from '../lib/storage'
import { fmtTime, num, today, uid } from '../lib/format'
import { METHOD, METHODS, WEEKDAYS } from '../lib/status'

type Tab = 'clinic' | 'work' | 'lists' | 'prefs' | 'data'
export default function SettingsPage() {
  const [sp, setSp] = useSearchParams(), tab = (sp.get('tab') ?? 'clinic') as Tab
  return (
    <div className="space-y-4"><PageHeader title="الإعدادات" /><Tabs<Tab> value={tab} onChange={(t) => setSp({ tab: t }, { replace: true })} options={[['clinic', 'بيانات العيادة'], ['work', 'العمل والغرف'], ['lists', 'القوائم والمالية'], ['prefs', 'تفضيلات العرض'], ['data', 'البيانات والتثبيت']]} />
      <div className="max-w-4xl">{tab === 'clinic' ? <Clinic /> : tab === 'work' ? <Work /> : tab === 'lists' ? <Lists /> : tab === 'prefs' ? <Prefs /> : <Data />}</div></div>
  )
}
function Clinic() {
  const s = useDB().settings, [f, set] = useState({ clinicName: s.clinicName, address: s.address, phone: s.phone, logo: s.logo, dateFormat: s.dateFormat }), ref = useRef<HTMLInputElement>(null)
  return (
    <Panel title="بيانات العيادة"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!f.clinicName.trim()) return toast('اكتب اسم العيادة', 'error'); run(() => saveSettings(f), 'تم حفظ بيانات العيادة') }}>
      <div className="flex flex-wrap items-center gap-4">{f.logo ? <img src={f.logo} alt="شعار العيادة" className="size-18 rounded-2xl border object-contain" /> : <Mark size={72} />}<div><input ref={ref} type="file" accept="image/*" className="sr-only" aria-label="اختيار شعار" onChange={async (e) => { const x = e.target.files?.[0]; if (x) try { set({ ...f, logo: (await readAttachment(x)).dataUrl }) } catch { toast('تعذّرت قراءة الصورة', 'error') } }} /><div className="flex gap-2"><Button variant="outline" size="sm" icon={ImagePlus} onClick={() => ref.current?.click()}>اختيار شعار</Button>{f.logo && <Button variant="ghost" size="sm" onClick={() => set({ ...f, logo: '' })}>إزالة</Button>}</div><p className="mt-1 text-[13px] text-soft">يظهر أعلى الفواتير والتقارير المطبوعة</p></div></div>
      <Row><Field label="اسم العيادة" required><Input value={f.clinicName} onChange={(e) => set({ ...f, clinicName: e.target.value })} /></Field><Field label="الهاتف"><Input dir="ltr" className="text-end" value={f.phone} onChange={(e) => set({ ...f, phone: e.target.value })} /></Field></Row>
      <Field label="العنوان"><Textarea rows={2} value={f.address} onChange={(e) => set({ ...f, address: e.target.value })} /></Field>
      <Row><Field label="العملة"><Input value="جنيه مصري (EGP)" disabled readOnly /></Field><Field label="تنسيق التاريخ"><Select value={f.dateFormat} onChange={(e) => set({ ...f, dateFormat: e.target.value as ClinicSettings['dateFormat'] })} options={[['long', '30 ديسمبر 2026'], ['numeric', '30/12/2026']]} /></Field></Row>
      <Button type="submit">حفظ البيانات</Button></form></Panel>
  )
}
function Work() {
  const db = useDB(), s = db.settings, [room, setRoom] = useState('')
  const hours = (p: Partial<ClinicSettings['hours']>) => { const h = { ...s.hours, ...p }; if (h.from >= h.to) return toast('وقت الفتح يسبق وقت الإغلاق', 'error'); saveSettings({ hours: h }) }
  return (
    <div className="space-y-4">
      <Panel title="ساعات العمل"><Row cols={3}><Field label="من"><Input type="time" value={s.hours.from} onChange={(e) => e.target.value && hours({ from: e.target.value })} /></Field><Field label="إلى"><Input type="time" value={s.hours.to} onChange={(e) => e.target.value && hours({ to: e.target.value })} /></Field><Field label="مدة الموعد الافتراضية"><Select value={String(s.defaultDuration)} onChange={(e) => saveSettings({ defaultDuration: Number(e.target.value) })} options={[15, 20, 30, 45, 60].map((m) => [String(m), `${m} دقيقة`] as const)} /></Field></Row>
        <p className="mt-4 mb-1.5 text-[13px] font-medium text-soft">أيام الإجازة الأسبوعية</p><div className="flex flex-wrap gap-1.5">{[6, 0, 1, 2, 3, 4, 5].map((d) => { const on = s.hours.closedDays.includes(d); return <button type="button" key={d} aria-pressed={on} onClick={() => hours({ closedDays: on ? s.hours.closedDays.filter((x) => x !== d) : [...s.hours.closedDays, d] })} className={cx('min-h-9 rounded-lg border px-3 text-[13.5px]', on ? 'border-navy bg-navy text-white' : 'border-[#cbd5e1]')}>{WEEKDAYS[d]}</button> })}</div><p className="mt-2 text-[13px] text-soft">تعمل العيادة من {fmtTime(s.hours.from)} إلى {fmtTime(s.hours.to)}</p></Panel>
      <Panel title="غرف العلاج"><ul className="space-y-2">{s.rooms.map((r) => <li key={r.id} className="flex gap-2"><Input aria-label="اسم الغرفة" defaultValue={r.name} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== r.name) run(() => saveSettings({ rooms: s.rooms.map((x) => (x.id === r.id ? { ...x, name: v } : x)) }), 'تم تعديل اسم الغرفة'); else e.target.value = r.name }} /><IconButton icon={Trash2} label={`حذف ${r.name}`} tone="danger" onClick={async () => { if (db.appointments.some((a) => a.roomId === r.id)) return toast(`${r.name} عليها مواعيد مسجلة ولا يمكن حذفها`, 'error'); if (await confirmDialog({ title: `حذف ${r.name}؟`, confirm: 'حذف الغرفة', danger: true })) saveSettings({ rooms: s.rooms.filter((x) => x.id !== r.id) }) }} /></li>)}</ul>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (room.trim()) { saveSettings({ rooms: [...s.rooms, { id: uid('rm'), name: room.trim() }] }); setRoom('') } }}><Input aria-label="غرفة جديدة" placeholder="اسم غرفة جديدة" value={room} onChange={(e) => setRoom(e.target.value)} /><Button type="submit" variant="outline" icon={Plus}>إضافة</Button></form></Panel>
      <ListEditor title="الخزائن" items={s.registers} used={(x) => db.shifts.some((y) => y.register === x)} onChange={(registers) => saveSettings({ registers })} />
    </div>
  )
}
function ListEditor({ title, items, onChange, used }: { title: string; items: string[]; onChange: (v: string[]) => void; used: (x: string) => boolean }) {
  const [t, setT] = useState('')
  return (
    <Panel title={title}><ul className="flex flex-wrap gap-2">{items.map((x) => <li key={x} className="flex items-center gap-1 rounded-full border ps-3.5 pe-1"><span>{x}</span><IconButton icon={Trash2} label={`حذف ${x}`} className="size-8" onClick={() => (items.length === 1 ? toast('يجب بقاء عنصر واحد على الأقل', 'error') : used(x) ? toast(`«${x}» مستخدم في سجلات حالية ولا يمكن حذفه`, 'error') : onChange(items.filter((y) => y !== x)))} /></li>)}</ul>
      <form className="mt-3 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); const v = t.trim(); if (!v) return; if (items.includes(v)) return toast('العنصر موجود بالفعل', 'error'); onChange([...items, v]); setT('') }}><Input aria-label={`إضافة إلى ${title}`} placeholder="عنصر جديد" value={t} onChange={(e) => setT(e.target.value)} /><Button type="submit" variant="outline" icon={Plus}>إضافة</Button></form></Panel>
  )
}
function Lists() {
  const db = useDB(), s = db.settings
  return (
    <div className="space-y-4">
      <Panel title="طرق الدفع المتاحة"><div className="flex flex-wrap gap-x-6 gap-y-2">{METHODS.map((m) => <Check2 key={m} label={METHOD[m]} checked={s.methods.includes(m)} onChange={(v) => { const n = METHODS.filter((x) => (x === m ? v : s.methods.includes(x))); if (n.length) saveSettings({ methods: n }); else toast('اترك طريقة دفع واحدة على الأقل', 'error') }} />)}</div></Panel>
      <Panel title="الضريبة"><Check2 checked={s.taxEnabled} onChange={(v) => saveSettings({ taxEnabled: v })} label="إضافة ضريبة على الفواتير الجديدة" />{s.taxEnabled && <Field label="النسبة" className="mt-3 max-w-40"><NumberInput suffix="%" max={100} value={s.taxRate} onValue={(v) => saveSettings({ taxRate: Math.min(100, Math.max(0, v || 0)) })} /></Field>}<p className="mt-2 text-[13px] text-soft">معطلة افتراضيًا، ولا تغيّر الفواتير السابقة. راجع محاسبك قبل تفعيلها.</p></Panel>
      <ListEditor title="تصنيفات الخدمات" items={s.serviceCategories} used={(x) => db.treatments.some((t) => t.category === x)} onChange={(serviceCategories) => saveSettings({ serviceCategories })} />
      <ListEditor title="بنود المصروفات" items={s.expenseCategories} used={(x) => db.expenses.some((t) => t.category === x)} onChange={(expenseCategories) => saveSettings({ expenseCategories })} />
      <ListEditor title="أنواع المواعيد" items={s.appointmentTypes} used={(x) => db.appointments.some((t) => t.type === x)} onChange={(appointmentTypes) => saveSettings({ appointmentTypes })} />
    </div>
  )
}
function Prefs() {
  const s = useDB().settings
  return <Panel title="تفضيلات العرض"><div className="space-y-5"><div><p className="mb-1.5 text-[13px] font-medium text-soft">كثافة الجداول</p><Segmented label="كثافة الجداول" value={s.prefs.density} onChange={(density) => saveSettings({ prefs: { ...s.prefs, density } })} options={[['comfortable', 'مريحة'], ['compact', 'مضغوطة']]} /></div><Check2 checked={s.prefs.reduceMotion} onChange={(reduceMotion) => saveSettings({ prefs: { ...s.prefs, reduceMotion } })} label="تقليل الحركة والانتقالات" /></div></Panel>
}
function Data() {
  const db = useDB(), saved = useStore((s) => s.savedAt), pwa = usePWA(), ref = useRef<HTMLInputElement>(null), [errors, setErrors] = useState<string[]>([])
  const count = (x: DB) => `${num(x.patients.length)} مريض، ${num(x.appointments.length)} موعد، ${num(x.invoices.length)} فاتورة`
  const load = async (file?: File) => {
    if (ref.current) ref.current.value = ''
    if (!file) return
    const r = parseBackup(await file.text())
    if ('errors' in r) return setErrors(r.errors)
    setErrors([])
    if (await confirmDialog({ title: 'استبدال البيانات الحالية؟', body: <>النسخة تحتوي على {count(r.db)}.<br />ستحل محل البيانات الحالية ({count(db)}). صدّر نسخة منها أولًا إذا كنت تحتاجها.</>, confirm: 'استبدال البيانات', danger: true })) { replaceDB(r.db); toast('تم استيراد النسخة الاحتياطية') }
  }
  return (
    <div className="space-y-4">
      <Alert tone="amber"><b>البيانات محفوظة على هذا الجهاز فقط.</b><br />تبقى بعد إغلاق التطبيق، وتضيع إذا مسحت بيانات المتصفح أو حذفت التطبيق. لا تتم مزامنتها مع أجهزة أخرى، وهي غير مشفّرة، فكل من يفتح الجهاز يستطيع رؤيتها. صدّر نسخة احتياطية بانتظام.</Alert>
      <Panel title="حالة التخزين"><Dl rows={[['مكان التخزين', 'localStorage في هذا المتصفح'], ['الحجم التقريبي', `${num(Math.round(storage.size() / 1024 / 102.4) / 10)} ميجابايت`], ['المحتوى', count(db)], ['آخر حفظ تلقائي', saved ? <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={15} className="text-[#1d6636]" />{new Date(saved).toLocaleTimeString('ar-EG-u-nu-latn')}</span> : 'محفوظ']]} /></Panel>
      <Panel title="النسخ الاحتياطي"><div className="flex flex-wrap gap-2"><Button icon={FileDown} onClick={() => download(`harraniya-backup-${today()}.json`, JSON.stringify(db), 'application/json')}>تصدير نسخة JSON</Button>{IS_PREVIEW && <Button variant="outline" icon={Copy} onClick={() => navigator.clipboard.writeText(JSON.stringify(db)).then(() => toast('تم نسخ النسخة الاحتياطية'), () => toast('تعذّر النسخ', 'error'))}>نسخ JSON</Button>}<input ref={ref} type="file" accept=".json,application/json" className="sr-only" aria-label="اختيار نسخة احتياطية" onChange={(e) => load(e.target.files?.[0])} /><Button variant="outline" icon={FileUp} onClick={() => ref.current?.click()}>استيراد نسخة JSON</Button></div>
        <p className="mt-2 text-[13px] text-soft">يُفحص الملف بالكامل قبل الاستيراد، ولا يُستبدل شيء إلا بعد تأكيدك.</p>{!!errors.length && <Alert tone="red" className="mt-3"><b>لم يتم الاستيراد. بياناتك الحالية كما هي.</b><ul className="list-inside list-disc">{errors.map((e) => <li key={e}>{e}</li>)}</ul></Alert>}</Panel>
      <Panel title="تثبيت التطبيق">{IS_PREVIEW ? <p className="text-soft">التثبيت متاح بعد نشر المشروع على رابط HTTPS، وليس من نسخة المعاينة.</p> : pwa.installed ? <p className="flex items-center gap-2"><CheckCircle2 size={18} className="text-[#1d6636]" />التطبيق مثبّت على هذا الجهاز ويعمل بدون إنترنت.</p> : pwa.canInstall ? <Button variant="teal" icon={Download} onClick={askInstall}>تثبيت التطبيق على الجهاز</Button> : <p className="flex gap-2 text-soft"><Smartphone size={18} className="mt-1 shrink-0" />{isIOS ? 'من سفاري: افتح زر المشاركة، ثم اختر «إضافة إلى الشاشة الرئيسية».' : 'من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يحتاج التثبيت رابط HTTPS.'}</p>}</Panel>
      <Panel title="التصفير والعرض التجريبي"><div className="flex flex-wrap gap-2"><Button variant="danger" icon={Trash2} onClick={async () => { if (await confirmDialog({ title: 'تصفير النظام بالكامل؟', body: 'يُحذف كل شيء نهائيًا من هذا الجهاز: المرضى والمواعيد والفواتير والورديات والموظفون والإعدادات، ويبدأ النظام من شاشة الإعداد. صدّر نسخة احتياطية أولًا إذا كنت تحتاج البيانات.', confirm: 'تصفير النظام', danger: true })) resetAll() }}>تصفير النظام</Button><Button variant="outline" icon={RotateCcw} onClick={async () => { if (await confirmDialog({ title: 'تحميل بيانات تجريبية؟', body: 'تحل مرضى وفواتير وهمية محل كل بياناتك الحالية على هذا الجهاز. استخدمها للعرض على العملاء فقط.', confirm: 'تحميل التجريبية', danger: true })) { await loadDemo(); toast('تم تحميل البيانات التجريبية') } }}>تحميل بيانات تجريبية للعرض</Button></div></Panel>
    </div>
  )
}
