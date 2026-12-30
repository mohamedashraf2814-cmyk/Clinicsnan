import { BarChart3, Boxes, CalendarDays, ClipboardList, Clock4, ConciergeBell, FlaskConical, LayoutDashboard, MessageCircle, ReceiptText, Settings, Smile, Stethoscope, Tags, UserRoundCog, UsersRound, Wallet } from 'lucide-react'
import type { Icon } from './components/ui'
import type { Role } from './types'

export interface NavItem { to: string; label: string; icon: Icon }
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: 'التشغيل اليومي', items: [
    { to: '/', label: 'الرئيسية', icon: LayoutDashboard }, { to: '/reception', label: 'الاستقبال', icon: ConciergeBell },
    { to: '/appointments', label: 'المواعيد', icon: CalendarDays }, { to: '/patients', label: 'المرضى', icon: UsersRound },
    { to: '/followups', label: 'المتابعات', icon: MessageCircle },
  ] },
  { group: 'العيادة', items: [
    { to: '/clinical', label: 'الملف الطبي', icon: Stethoscope }, { to: '/odontogram', label: 'مخطط الأسنان', icon: Smile },
    { to: '/plans', label: 'خطط العلاج', icon: ClipboardList }, { to: '/services', label: 'الخدمات والأسعار', icon: Tags }, { to: '/lab', label: 'المعامل الخارجية', icon: FlaskConical },
  ] },
  { group: 'المالية', items: [
    { to: '/billing', label: 'الفواتير والمدفوعات', icon: ReceiptText }, { to: '/shifts', label: 'الورديات', icon: Clock4 }, { to: '/accounting', label: 'الحسابات والمصروفات', icon: Wallet },
  ] },
  { group: 'الإدارة', items: [
    { to: '/inventory', label: 'المخزون', icon: Boxes }, { to: '/staff', label: 'الأطباء والموظفون', icon: UserRoundCog },
    { to: '/reports', label: 'التقارير', icon: BarChart3 }, { to: '/settings', label: 'الإعدادات', icon: Settings },
  ] },
]
const ACCESS: Partial<Record<Role, string[]>> = {
  dentist: ['/', '/appointments', '/followups', '/patients', '/clinical', '/odontogram', '/plans', '/services', '/lab', '/staff'],
  assistant: ['/reception', '/appointments', '/followups', '/patients', '/clinical', '/odontogram', '/lab', '/inventory'],
  receptionist: ['/reception', '/', '/appointments', '/followups', '/patients', '/services', '/billing', '/shifts', '/lab'],
  accountant: ['/', '/followups', '/billing', '/shifts', '/accounting', '/services', '/lab', '/inventory', '/reports'],
}
/** محاكاة صلاحيات في الواجهة فقط، وليست حماية فعلية للبيانات */
export const canOpen = (role: Role, path: string) => { const a = ACCESS[role]; return !a || a.includes(`/${path.split('/')[1] ?? ''}`) }
export const homeOf = (role: Role) => ACCESS[role]?.[0] ?? '/'
export const navFor = (role: Role) => NAV.map((g) => ({ ...g, items: g.items.filter((i) => canOpen(role, i.to)) })).filter((g) => g.items.length)
