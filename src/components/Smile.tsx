import { useMemo } from 'react'

/** هندسة الابتسامة: صفّان من الأسنان على منحنى واحد بعرض الشاشة */
export interface SmileSize { w: number; h: number; seam: number }
const WEIGHTS = [1.28, 1, 1.08, 0.98, 1, 1.12]
export const smileMetrics = ({ w, h }: SmileSize) => {
  const half = w < 640 ? 4 : w < 1100 ? 5 : 6, ws = WEIGHTS.slice(0, half), k = (w * 1.02) / (2 * ws.reduce((a, b) => a + b, 0))
  const toothH = Math.min(k * 1.28, h * 0.145), depth = Math.min(w * 0.085, h * 0.075)
  return { half, ws, k, toothH, depth, gum: toothH * 0.36 }
}
export function Jaw({ size, lower, lit, spread }: { size: SmileSize; lower?: boolean; lit: number; spread: boolean }) {
  const { half, ws, k, toothH, depth, gum } = smileMetrics(size), { w, seam } = size
  const teeth = useMemo(() => {
    const out: { x: number; tw: number; i: number }[] = []
    for (const s of [-1, 1]) { let x = 0; ws.forEach((v, i) => { out.push({ x: w / 2 + s * (x + (v * k) / 2), tw: v * k, i }); x += v * k }) }
    return out.sort((a, b) => a.x - b.x)
  }, [w, k, half])
  const curve = (x: number) => seam - depth * ((x - w / 2) / (w / 2)) ** 2
  const d = lower ? 1 : -1, H = toothH * (lower ? 0.84 : 1)
  const dip = (off: number) => d * (H * 0.68 + off), top = (off: number) => d * (H * 1.16 + off)
  // خط اللثة: قوس فوق كل سن وقمة صغيرة بين كل سنين
  const edge = (off: number) => teeth.map((t, n) => { const a = t.x - t.tw / 2, b = t.x + t.tw / 2; return `${n ? '' : `M${a} ${curve(a) + dip(off)}`}Q${t.x} ${curve(t.x) + top(off)} ${b} ${curve(b) + dip(off)}` }).join('')
  const back = (off: number) => [...teeth].reverse().map((t) => { const a = t.x - t.tw / 2; return `Q${t.x} ${curve(t.x) + top(off)} ${a} ${curve(a) + dip(off)}` }).join('')
  const first = teeth[0], last = teeth[teeth.length - 1], x0 = first.x - first.tw / 2, x1 = last.x + last.tw / 2, far = lower ? 4000 : -4000, id = lower ? 'gum-l' : 'gum-u'
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-x-0 top-0 overflow-visible" width={w} height={size.h}>
      <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={seam + d * H * 0.6} y2={seam + d * (H + gum * 1.6)}><stop offset="0" stopColor="#ff9c8d" /><stop offset="1" stopColor="#c94f5c" /></linearGradient></defs>
      <path d={`${edge(gum)}L${x1} ${far}L${x0} ${far}Z`} fill="#0b2545" />
      <g className="pointer-events-auto">{teeth.map((t) => {
        const on = t.i < lit || undefined, c = t.tw / 2, slope = (-2 * depth * (t.x - w / 2)) / (w / 2) ** 2, tip = t.i === 2 ? H * 0.07 : 0
        const path = `M${-c * 0.8} ${d * H * 0.86}C${-c * 0.98} ${d * H * 0.66} ${-c} ${d * H * 0.4} ${-c * 0.95} ${d * H * 0.16}Q${-c * 0.9} ${d * H * 0.02} ${-c * 0.5} ${d * H * 0.01}Q0 ${-d * tip} ${c * 0.5} ${d * H * 0.01}Q${c * 0.9} ${d * H * 0.02} ${c * 0.95} ${d * H * 0.16}C${c} ${d * H * 0.4} ${c * 0.98} ${d * H * 0.66} ${c * 0.8} ${d * H * 0.86}Z`
        return (
          <g key={t.x} transform={`translate(${t.x} ${curve(t.x)}) rotate(${((Math.atan(slope) * 180) / Math.PI) * 0.85})`}>
            <path d={path} className="smile-tooth" data-lit={on} style={{ transitionDelay: spread ? `${t.i * 95 + (lower ? 50 : 0)}ms` : '0ms' }} />
            <path d={`M${-c * 0.62} ${d * H * 0.72}C${-c * 0.74} ${d * H * 0.5} ${-c * 0.74} ${d * H * 0.36} ${-c * 0.66} ${d * H * 0.22}`} className="smile-shine" data-lit={on} strokeWidth={Math.max(2, c * 0.1)} style={{ animationDelay: `${(t.x / w) * 1.1}s` }} />
          </g>
        )
      })}</g>
      <path d={`${edge(0)}L${x1} ${curve(x1) + dip(gum)}${back(gum)}Z`} fill={`url(#${id})`} />
    </svg>
  )
}
