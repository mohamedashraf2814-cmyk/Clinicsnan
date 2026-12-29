/** علامة نجاح تُرسم أمام المستخدم مع لمعات صغيرة */
export const SuccessMark = () => (
  <svg viewBox="0 0 120 120" width="104" height="104" aria-hidden className="mx-auto mb-1 block">
    {Array.from({ length: 10 }, (_, i) => <g key={i} transform={`rotate(${i * 36} 60 60)`}><circle className="spark" cx="60" cy="22" r={i % 2 ? 3 : 4.5} fill={i % 2 ? '#0e9c93' : '#ff8a7a'} /></g>)}
    <circle className="draw" cx="60" cy="60" r="31" fill="#e2f6f3" stroke="#0e9c93" strokeWidth="5" pathLength={1} />
    <path className="draw draw-late" d="m46 61 10 10 19-21" fill="none" stroke="#0b7f79" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
  </svg>
)
