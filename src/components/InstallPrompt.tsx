import { useEffect, useState } from 'react'
import { Download, EllipsisVertical, Share, SquarePlus } from 'lucide-react'
import { install, isIOS, usePWA } from '../pwa'
import { BRAND } from '../lib/brand'
import { IS_PREVIEW } from '../lib/env'
import { toast } from '../store/ui'
import { Mark } from './Mark'
import { Button, Modal, type Icon } from './ui'

const KEY = 'install-later'
const later = () => { try { return sessionStorage.getItem(KEY) === '1' } catch { return false } }
/** متصفحات فيسبوك وإنستجرام الداخلية لا تسمح بالتثبيت */
const inApp = /FBAN|FBAV|FB_IAB|Instagram/i.test(navigator.userAgent)

/** تظهر مع كل فتح من المتصفح حتى يُثبَّت التطبيق؛ «لاحقًا» يخفيها حتى الفتح التالي */
export function InstallPrompt() {
  const pwa = usePWA(), [open, setOpen] = useState(false)
  useEffect(() => { if (IS_PREVIEW || later()) return; const t = setTimeout(() => setOpen(true), 700); return () => clearTimeout(t) }, [])
  if (!open || pwa.installed) return null
  const close = () => { try { sessionStorage.setItem(KEY, '1') } catch { /* التخزين محجوب */ } setOpen(false) }
  const go = async () => { const ok = await install(); close(); if (ok) toast('تم تثبيت التطبيق، افتحه من الشاشة الرئيسية') }
  const steps: [Icon, string][] = inApp ? [[EllipsisVertical, 'افتح قائمة هذه الصفحة'], [Share, `اختر «فتح في ${isIOS ? 'Safari' : 'Chrome'}» ثم ثبّت التطبيق من هناك`]]
    : isIOS ? [[Share, 'اضغط زر المشاركة في المتصفح'], [SquarePlus, 'اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»']]
      : [[EllipsisVertical, 'افتح قائمة المتصفح'], [SquarePlus, 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»']]
  const direct = pwa.canInstall && !inApp
  return (
    <Modal size="sm" title="ثبّت التطبيق على جهازك" onClose={close} footer={<><Button variant="outline" onClick={close}>لاحقًا</Button>{direct && <Button variant="teal" icon={Download} onClick={go}>تثبيت التطبيق</Button>}</>}>
      <div className="flex items-center gap-3.5"><Mark size={60} /><div><b className="block text-[17px]">{BRAND}</b><p className="text-soft">أيقونة على شاشتك، يفتح بسرعة ويعمل بدون إنترنت.</p></div></div>
      {!direct && <ol className="mt-4 space-y-2">{steps.map(([I, t]) => <li key={t} className="flex items-center gap-3 rounded-xl bg-canvas px-3.5 py-3"><I size={20} className="shrink-0 text-teal" />{t}</li>)}</ol>}
    </Modal>
  )
}
