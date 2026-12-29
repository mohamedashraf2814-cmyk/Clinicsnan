import type {
  ActivityLog, AppointmentStatus, InvoiceStatus, LabStatus, PatientStatus, PaymentMethod, PlanStatus, Priority, Role, TxCategory,
} from '../types'

export type Tone = 'blue' | 'teal' | 'amber' | 'green' | 'red' | 'gray' | 'violet'
type Meta<K extends string> = Record<K, { label: string; tone: Tone }>

export const APPT: Meta<AppointmentStatus> = {
  confirmed: { label: 'مؤكد', tone: 'blue' },
  arrived: { label: 'وصل', tone: 'violet' },
  waiting: { label: 'في الانتظار', tone: 'amber' },
  in_session: { label: 'داخل الجلسة', tone: 'teal' },
  completed: { label: 'مكتمل', tone: 'green' },
  cancelled: { label: 'ملغي', tone: 'gray' },
  no_show: { label: 'لم يحضر', tone: 'red' },
}
export const PATIENT: Meta<PatientStatus> = {
  new: { label: 'جديد', tone: 'blue' },
  waiting: { label: 'في الانتظار', tone: 'amber' },
  in_clinic: { label: 'داخل العيادة', tone: 'teal' },
  in_treatment: { label: 'تحت العلاج', tone: 'violet' },
  done: { label: 'مكتمل', tone: 'green' },
  cancelled: { label: 'تم الإلغاء', tone: 'gray' },
  no_show: { label: 'لم يحضر', tone: 'red' },
}
export const PLAN: Meta<PlanStatus> = {
  proposed: { label: 'مقترح', tone: 'blue' },
  awaiting: { label: 'بانتظار موافقة المريض', tone: 'amber' },
  approved: { label: 'معتمد', tone: 'violet' },
  in_progress: { label: 'قيد التنفيذ', tone: 'teal' },
  completed: { label: 'مكتمل', tone: 'green' },
  paused: { label: 'متوقف', tone: 'red' },
  cancelled: { label: 'ملغي', tone: 'gray' },
}
export const PRIORITY: Meta<Priority> = {
  urgent: { label: 'عاجلة', tone: 'red' },
  high: { label: 'مرتفعة', tone: 'amber' },
  normal: { label: 'عادية', tone: 'blue' },
  low: { label: 'منخفضة', tone: 'gray' },
}
export const INVOICE: Meta<InvoiceStatus> = {
  paid: { label: 'مدفوعة', tone: 'green' },
  partial: { label: 'مدفوعة جزئيًا', tone: 'amber' },
  unpaid: { label: 'غير مدفوعة', tone: 'red' },
  cancelled: { label: 'ملغاة', tone: 'gray' },
}
export const LAB: Meta<LabStatus> = {
  new: { label: 'جديد', tone: 'blue' },
  sent: { label: 'تم الإرسال للمعمل', tone: 'violet' },
  in_progress: { label: 'قيد التنفيذ', tone: 'amber' },
  ready: { label: 'جاهز للاستلام', tone: 'teal' },
  received: { label: 'تم الاستلام', tone: 'green' },
  delivered: { label: 'تم التسليم للمريض', tone: 'gray' },
}
export const VISIT: Meta<'open' | 'completed'> = {
  open: { label: 'مفتوحة', tone: 'teal' },
  completed: { label: 'مكتملة', tone: 'green' },
}
export const SHIFT: Meta<'open' | 'closed'> = {
  open: { label: 'مفتوحة', tone: 'teal' },
  closed: { label: 'مغلقة', tone: 'gray' },
}
export const METHOD: Record<PaymentMethod, string> = {
  cash: 'نقدي', card: 'فيزا / بطاقة', wallet: 'محفظة إلكترونية', bank: 'تحويل بنكي', other: 'أخرى',
}
export const METHODS = Object.keys(METHOD) as PaymentMethod[]
export const TX: Record<TxCategory, string> = {
  invoice: 'تحصيل فاتورة', refund: 'استرداد', expense: 'مصروف', other_in: 'وارد آخر', other_out: 'منصرف آخر',
}
export const ROLE: Record<Role, string> = {
  dentist: 'طبيب أسنان', assistant: 'مساعد طبيب', receptionist: 'موظف استقبال', accountant: 'محاسب', manager: 'مدير', admin: 'مسؤول النظام',
}
export const ACTIVITY: Record<ActivityLog['type'], string> = {
  patient: 'المرضى', appointment: 'المواعيد', clinical: 'الملف الطبي', plan: 'خطط العلاج', billing: 'الفواتير',
  shift: 'الورديات', expense: 'المصروفات', inventory: 'المخزون', lab: 'المعامل', settings: 'الإعدادات',
}
export const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const COMMISSION_CATEGORY = 'عمولات الأطباء'
export const LAB_CATEGORY = 'معامل خارجية'
export const SUPPLIES_CATEGORY = 'مستلزمات طبية'
