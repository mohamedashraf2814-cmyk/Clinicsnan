import type { DentalToothCondition, Surface, ToothCondition } from '../types'
import { CONDITION, isPrimary, isUpper, surfaceAt, surfaceName, toothKind } from '../lib/dental'

type Rec = Pick<DentalToothCondition, 'conditions' | 'surfaces'> | undefined
const C = Object.fromEntries(Object.entries(CONDITION).map(([k, v]) => [k, v.color])) as Record<ToothCondition, string>

/** مسارات جانبية: الجذر لأعلى والتاج لأسفل (الفك العلوي)، والسفلي انعكاس رأسي لها */
const SHAPE = {
  incisor: { w: 44, crown: 'M12 50C9.5 60 8.5 72 10.5 80Q22 84 33.5 80C35.5 72 34.5 60 32 50Q22 44 12 50Z', root: 'M13 52C14 34 18 12 22 5C26 12 30 34 31 52Q22 46 13 52Z', canals: ['M22 12L22 60'], shine: 'M15.5 56C14 63 13.8 70 14.5 76' },
  canine: { w: 44, crown: 'M12 50C8.5 60 8.5 68 12.5 74L22 84L31.5 74C35.5 68 35.5 60 32 50Q22 44 12 50Z', root: 'M13 52C13.5 32 18 8 22 2C26 8 30.5 32 31 52Q22 46 13 52Z', canals: ['M22 9L22 60'], shine: 'M15 56C13.5 62 13.5 67 15.5 72' },
  premolar: { w: 46, crown: 'M11 50C7.5 58 7 69 11 76Q15 80.5 19 78L23 75L27 78Q31 80.5 35 76C39 69 38.5 58 35 50Q23 44 11 50Z', root: 'M12 52C13 34 18 13 23 6C28 13 33 34 34 52Q23 46 12 52Z', canals: ['M23 13L23 60'], shine: 'M14 56C12.3 62 12.3 68 14 73' },
  molar: { w: 60, crown: 'M9 50C4.5 58 4 70 8.5 77Q14 82 21 78L30 74.500L39 78Q46 82 51.5 77C56 70 55.5 58 51 50Q30 43 9 50Z', root: 'M10 52C8.5 36 10.5 18 15 8C19 15 20.5 27 22.5 37C25 27 27 15 30 7C33 15 35 27 37.5 37C39.5 27 41 15 45 8C49.5 18 51.5 36 50 52Q30 46 10 52Z', canals: ['M15.5 15C16 32 21 46 25 58', 'M30 14L30 58', 'M44.5 15C44 32 39 46 35 58'], shine: 'M12 56C10 63 10 69 12 74' },
  molarLow: { w: 60, crown: 'M9 50C4.5 58 4 70 8.5 77Q14 82 21 78L30 74.500L39 78Q46 82 51.5 77C56 70 55.5 58 51 50Q30 43 9 50Z', root: 'M10 52C8 34 11 16 17.5 7C23 15 26 28 30 40C34 28 37 15 42.5 7C49 16 52 34 50 52Q30 46 10 52Z', canals: ['M18 14C18.5 32 22 46 26 58', 'M42 14C41.5 32 38 46 34 58'], shine: 'M12 56C10 63 10 69 12 74' },
}

export const shapeOf = (t: number) => { const k = toothKind(t); return k === 'molar' ? (isUpper(t) ? SHAPE.molar : SHAPE.molarLow) : SHAPE[k] }

/** الرسم الجانبي للسن مع كل حالاته */
export function ToothSide({ tooth, rec, height = 92 }: { tooth: number; rec: Rec; height?: number }) {
  const s = shapeOf(tooth), c = rec?.conditions ?? [], has = (x: ToothCondition) => c.includes(x)
  const missing = has('missing'), extracted = has('extracted'), implant = has('implant'), up = isUpper(tooth)
  const crownFill = has('crown') ? '#f0cd7c' : '#fffdf8', cx = s.w / 2
  return (
    <svg viewBox={`0 0 ${s.w} 90`} height={isPrimary(tooth) ? height * 0.86 : height} aria-hidden className="block max-w-full">
      <g transform={up ? undefined : 'matrix(1 0 0 -1 0 90)'} opacity={extracted ? 0.35 : 1} strokeLinejoin="round" strokeLinecap="round">
        {missing ? <path d={s.crown} fill="none" stroke={C.missing} strokeWidth="1.4" strokeDasharray="3 3" /> : <>
          {implant ? (
            <g stroke={C.implant} fill="#bfe5e2" strokeWidth="1.4">
              <path d={`M${cx - 6.5} 44H${cx + 6.5}L${cx + 4} 12Q${cx} 7 ${cx - 4} 12Z`} />
              {[18, 24, 30, 36, 42].map((y) => <path key={y} d={`M${cx - 4 - y / 14} ${y}L${cx + 4 + y / 14} ${y - 3}`} fill="none" />)}
              <path d={`M${cx - 4} 44V52H${cx + 4}V44`} fill="#dff2f0" />
            </g>
          ) : <path d={s.root} fill="#f3e6cf" stroke="#b9a37d" strokeWidth="1.2" />}
          {has('root_canal') && s.canals.map((d) => <path key={d} d={d} fill="none" stroke={C.root_canal} strokeWidth="2.6" />)}
          <path d={s.crown} fill={crownFill} stroke={has('crown') ? C.crown : '#8ea0b4'} strokeWidth="1.3" />
          {has('crown') && <path d={`M${cx - 9} 56V72M${cx} 54V73M${cx + 9} 56V72`} stroke="#d9a93f" strokeWidth="1" opacity=".7" />}
          <path d={s.shine} fill="none" stroke="#fff" strokeWidth="2.2" opacity=".9" />
          {has('filling') && !has('crown') && <path d={`M${cx - 7} 77Q${cx - 5} 66 ${cx} 66Q${cx + 5} 66 ${cx + 7} 77Q${cx} 74 ${cx - 7} 77Z`} fill={C.filling} />}
          {has('caries') && <path d={`M${cx + 3} 62q5-4 8 1q2 6-3 8q-6 1-7-4q0-3 2-5Z`} fill={C.caries} />}
          {has('perio') && <path d={`M${cx - s.w / 2 + 3} 51q${s.w / 12}-6 ${s.w / 6} 0t${s.w / 6} 0t${s.w / 6} 0t${s.w / 6} 0t${s.w / 6} 0`} fill="none" stroke={C.perio} strokeWidth="2.6" />}
        </>}
      </g>
      {extracted && <path d={`M${cx - 13} 20L${cx + 13} 70M${cx + 13} 20L${cx - 13} 70`} stroke={C.extracted} strokeWidth="3" strokeLinecap="round" />}
      {has('follow_up') && <circle cx={s.w - 7} cy={up ? 10 : 80} r="5" fill={C.follow_up} stroke="#fff" strokeWidth="1.5" />}
    </svg>
  )
}

const ZONE = { top: 'M2 2H38L28 12H12Z', bottom: 'M2 38H38L28 28H12Z', left: 'M2 2V38L12 28V12Z', right: 'M38 2V38L28 28V12Z', center: 'M12 12H28V28H12Z' } as const
/** مخطط الأسطح الخمسة. يصبح تفاعليًا إذا مُرّر onPick */
export function Surfaces({ tooth, rec, size = 26, onPick }: { tooth: number; rec: Rec; size?: number; onPick?: (s: Surface) => void }) {
  const at = surfaceAt(tooth), gone = rec?.conditions.some((c) => c === 'missing' || c === 'extracted')
  const whole = rec?.conditions.includes('crown') ? '#f0cd7c' : '#fff'
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className="block" aria-hidden={!onPick} role={onPick ? 'group' : undefined} opacity={gone ? 0.35 : 1}>
      {(Object.keys(ZONE) as (keyof typeof ZONE)[]).map((z) => {
        const s = at[z], m = rec?.surfaces[s]
        return <path key={z} d={ZONE[z]} fill={m ? C[m] : whole} stroke={onPick ? '#6f859d' : '#9aabbd'} strokeWidth={onPick ? 0.8 : 1.4} strokeLinejoin="round"
          {...(onPick ? { role: 'button', tabIndex: 0, 'aria-label': `${surfaceName(tooth, s)}${m ? `: ${CONDITION[m].label}` : ''}`, onClick: () => onPick(s), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(s) } }, className: 'cursor-pointer transition-[fill] hover:brightness-95' } : {})} />
      })}
    </svg>
  )
}
