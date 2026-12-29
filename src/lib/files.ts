import { toast } from '../store/ui'
import { IS_PREVIEW } from './env'

export function download(name: string, content: string, mime: string) {
  if (IS_PREVIEW) return toast('تنزيل الملفات غير متاح في نسخة المعاينة، ويعمل في التطبيق نفسه', 'info')
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast(`تم تنزيل ${name}`)
}
const cell = (v: string | number) => {
  // منع تفسير النص كمعادلة عند فتحه في Excel
  const s = typeof v === 'string' && /^[=+\-@\t]/.test(v) ? `'${v}` : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const exportCSV = (name: string, head: string[], rows: (string | number)[][]) =>
  download(`${name}.csv`, '\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8')

/** تصغير الصور قبل تخزينها لأن مساحة sessionStorage محدودة */
export async function readAttachment(file: File): Promise<{ dataUrl: string; size: number; mime: string }> {
  if (file.type.startsWith('image/')) {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const k = Math.min(1, 1000 / Math.max(img.width, img.height))
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) })
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
      const dataUrl = c.toDataURL('image/jpeg', 0.72)
      return { dataUrl, size: Math.round(dataUrl.length * 0.75), mime: 'image/jpeg' }
    } finally { URL.revokeObjectURL(url) }
  }
  if (file.size > 300 * 1024) throw new Error('الحد الأقصى للملف 300 كيلوبايت (الصور تُصغَّر تلقائيًا)')
  const dataUrl = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('تعذّر قراءة الملف')); r.readAsDataURL(file) })
  return { dataUrl, size: file.size, mime: file.type || 'application/octet-stream' }
}
