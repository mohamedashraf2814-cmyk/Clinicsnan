import type { ReactNode } from 'react'
import { create } from 'zustand'

export type ToastTone = 'success' | 'error' | 'info'
export interface ConfirmOptions { title: string; body?: ReactNode; confirm: string; danger?: boolean }
interface UI {
  toasts: { id: number; text: string; tone: ToastTone }[]
  confirm: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null
  dialogs: { key: number; name: string; props: Record<string, unknown> }[]
  print: { title: string; node: ReactNode } | null
}
export const useUI = create<UI>(() => ({ toasts: [], confirm: null, dialogs: [], print: null }))

let n = 0
export function toast(text: string, tone: ToastTone = 'success') {
  const id = ++n
  useUI.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }))
  setTimeout(() => useUI.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), tone === 'error' ? 6000 : 3200)
}
export const confirmDialog = (o: ConfirmOptions) => new Promise<boolean>((resolve) => useUI.setState({ confirm: { ...o, resolve } }))
export const printDoc = (title: string, node: ReactNode) => useUI.setState({ print: { title, node } })

export const pushDialog = (name: string, props: Record<string, unknown>) => useUI.setState((s) => ({ dialogs: [...s.dialogs, { key: ++n, name, props }] }))
export const closeDialog = (key: number) => useUI.setState((s) => ({ dialogs: s.dialogs.filter((d) => d.key !== key) }))

/** ينفّذ عملية ويعرض نتيجتها، ويحوّل أخطاء قواعد العمل إلى رسالة واضحة */
export function run<T>(fn: () => T, ok?: string): T | undefined {
  try { const r = fn(); if (ok) toast(ok); return r } catch (e) { toast(e instanceof Error ? e.message : 'تعذّر تنفيذ العملية', 'error'); return undefined }
}
