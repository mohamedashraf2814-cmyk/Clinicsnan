/** شعار نواجذ: ضرس بجذرين يكوّن قوس ابتسامة */
export const Mark = ({ size = 36, bare }: { size?: number; bare?: boolean }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="shrink-0">
    {!bare && <rect width="64" height="64" rx="16" fill="#0b2545" />}
    <path d="M18 14C10 15 9 26 13 33c3 6 3 17 8 18 5 1 4-13 11-13s6 14 11 13c5-1 5-12 8-18 4-7 3-18-5-19-6-1-9 3-14 3s-8-4-14-3Z" fill="#fff" />
    <path d="M20 25q12 9 24 0" fill="none" stroke="#0e9c93" strokeWidth="4.5" strokeLinecap="round" />
  </svg>
)
