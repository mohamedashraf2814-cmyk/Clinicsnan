import { useSyncExternalStore } from 'react'
import { IS_PREVIEW } from './lib/env'

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let state = { canInstall: false, installed: false, update: false, online: true }
let evt: InstallEvent | null = null, waiting: ServiceWorker | null = null
const subs = new Set<() => void>()
const set = (p: Partial<typeof state>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }

export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const usePWA = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)
export async function install() {
  if (!evt) return false
  await evt.prompt()
  const { outcome } = await evt.userChoice
  evt = null
  set({ canInstall: false })
  return outcome === 'accepted'
}
export const applyUpdate = () => { waiting?.postMessage({ type: 'SKIP_WAITING' }) }

export function startPWA() {
  set({ installed: matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true, online: navigator.onLine })
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evt = e as InstallEvent; set({ canInstall: true }) })
  addEventListener('appinstalled', () => { evt = null; set({ canInstall: false, installed: true }) })
  addEventListener('online', () => set({ online: true }))
  addEventListener('offline', () => set({ online: false }))
  void navigator.storage?.persist?.().catch(() => false)
  if (IS_PREVIEW || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const hadController = !!navigator.serviceWorker.controller
  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload() } })
  const boot = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js')
      const ready = (w: ServiceWorker | null) => { if (w && navigator.serviceWorker.controller) { waiting = w; set({ update: true }) } }
      ready(reg.waiting)
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => w.state === 'installed' && ready(w)) })
    } catch { /* التطبيق يعمل بدون التثبيت */ }
  }
  if (document.readyState === 'complete') void boot(); else addEventListener('load', boot)
}
