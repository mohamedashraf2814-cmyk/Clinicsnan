// نماذج البيانات — كل العلاقات بين السجلات تتم عبر معرّفات ثابتة (id)

export type ID = string
/** YYYY-MM-DD بالتوقيت المحلي */
export type Day = string
/** ISO timestamp */
export type Stamp = string

export type Role = 'dentist' | 'assistant' | 'receptionist' | 'accountant' | 'manager' | 'admin'
export type Gender = 'male' | 'female'

export interface Patient {
  id: ID
  number: string
  name: string
  phone: string
  phone2: string
  gender: Gender
  birthDate: Day
  address: string
  registeredAt: Day
  medicalHistory: string
  allergies: string[]
  chronic: string[]
  medications: string
  previousDental: string
  clinicalNotes: string
  emergencyName: string
  emergencyPhone: string
}

/** حالة المريض تُشتق من مواعيده وخططه ولا تُخزَّن */
export type PatientStatus = 'new' | 'waiting' | 'in_clinic' | 'in_treatment' | 'done' | 'cancelled' | 'no_show'

export type AppointmentStatus = 'confirmed' | 'arrived' | 'waiting' | 'in_session' | 'completed' | 'cancelled' | 'no_show'

export interface Appointment {
  id: ID
  number: string
  patientId: ID
  dentistId: ID
  roomId: ID
  date: Day
  start: string
  duration: number
  type: string
  status: AppointmentStatus
  notes: string
  receptionNotes: string
  walkIn: boolean
  arrivedAt?: Stamp
  startedAt?: Stamp
  completedAt?: Stamp
}

export interface WorkSchedule {
  days: number[] // 0 = الأحد
  from: string
  to: string
}

export interface Employee {
  id: ID
  name: string
  role: Role
  phone: string
  email: string
  active: boolean
  schedule: WorkSchedule
  // حقول الطبيب
  specialty?: string
  roomIds?: ID[]
  consultationFee?: number
  commissionRate?: number
}
export type Dentist = Employee & { role: 'dentist' }

/** خدمة في كتالوج العيادة */
export interface Treatment {
  id: ID
  name: string
  category: string
  description: string
  price: number
  minutes: number
  active: boolean
  /** الحالة التي تُسجَّل على السن تلقائيًا بعد تنفيذ الإجراء */
  toothResult?: ToothCondition
}

export type PlanStatus = 'proposed' | 'awaiting' | 'approved' | 'in_progress' | 'completed' | 'paused' | 'cancelled'
export type Priority = 'urgent' | 'high' | 'normal' | 'low'

export interface PlanItem {
  id: ID
  serviceId: ID
  name: string
  teeth: number[]
  description: string
  price: number
  qty: number
  discount: number
  minutes: number
  done: boolean
  doneAt?: Stamp
  invoiceId?: ID
  /** نصيب الإجراء من خصم الخطة العام، يُثبَّت عند الفوترة */
  planDiscountShare?: number
}

export interface TreatmentPlan {
  id: ID
  number: string
  patientId: ID
  dentistId: ID
  title: string
  priority: Priority
  status: PlanStatus
  items: PlanItem[]
  discount: number
  notes: string
  createdAt: Day
}

export interface ClinicalVisit {
  id: ID
  number: string
  patientId: ID
  dentistId: ID
  appointmentId?: ID
  date: Day
  complaint: string
  examination: string
  findings: string
  diagnosis: string
  treatmentNotes: string
  recommended: string
  instructions: string
  followUp: Day | ''
  status: 'open' | 'completed'
}

export type ToothCondition =
  | 'sound' | 'caries' | 'filling' | 'root_canal' | 'crown' | 'extracted'
  | 'missing' | 'follow_up' | 'perio' | 'implant'
export type Surface = 'M' | 'D' | 'O' | 'B' | 'L'
export type SurfaceMark = 'caries' | 'filling'

export interface DentalToothCondition {
  id: ID
  patientId: ID
  tooth: number
  conditions: ToothCondition[]
  surfaces: Partial<Record<Surface, SurfaceMark>>
  note: string
  updatedAt: Stamp
  updatedBy: ID
  history: { at: Stamp; by: ID; conditions: ToothCondition[]; note: string }[]
}

export interface Prescription {
  id: ID
  number: string
  patientId: ID
  dentistId: ID
  visitId?: ID
  date: Day
  items: { drug: string; dose: string; frequency: string; duration: string }[]
  notes: string
}

export interface Attachment {
  id: ID
  patientId: ID
  name: string
  kind: string
  mime: string
  size: number
  dataUrl: string
  note: string
  at: Stamp
}

export interface InvoiceItem {
  id: ID
  serviceId?: ID
  name: string
  teeth: number[]
  price: number
  qty: number
  discount: number
  planItemId?: ID
}

export type InvoiceStatus = 'paid' | 'partial' | 'unpaid' | 'cancelled'

/** المدفوع والمتبقي والحالة تُحسب من سجل المدفوعات ولا تُخزَّن */
export interface Invoice {
  id: ID
  number: string
  patientId: ID
  dentistId: ID
  planId?: ID
  appointmentId?: ID
  shiftId?: ID
  items: InvoiceItem[]
  discount: number
  taxRate: number
  date: Day
  dueDate: Day
  createdAt: Stamp
  cancelled: boolean
  notes: string
}

export type PaymentMethod = 'cash' | 'card' | 'wallet' | 'bank' | 'other'

export interface Payment {
  id: ID
  number: string
  invoiceId: ID
  patientId: ID
  kind: 'payment' | 'refund'
  amount: number
  method: PaymentMethod
  at: Stamp
  employeeId: ID
  shiftId?: ID
  note: string
}

export interface Shift {
  id: ID
  number: string
  register: string
  name: string
  employeeId: ID
  openedAt: Stamp
  openingCash: number
  notes: string
  status: 'open' | 'closed'
  closedAt?: Stamp
  closedBy?: ID
  countedCash?: number
  closingNotes?: string
  reviewedAt?: Stamp
  reviewedBy?: ID
  reviewNote?: string
}

export type TxCategory = 'invoice' | 'refund' | 'expense' | 'other_in' | 'other_out'

/** دفتر الحركات المالية: المصدر الوحيد لكل أرقام التحصيل والمصروفات */
export interface ShiftTransaction {
  id: ID
  number: string
  shiftId?: ID
  at: Stamp
  description: string
  category: TxCategory
  direction: 'in' | 'out'
  amount: number
  method: PaymentMethod
  employeeId: ID
  invoiceId?: ID
  paymentId?: ID
  expenseId?: ID
}

export interface Expense {
  id: ID
  number: string
  category: string
  description: string
  amount: number
  date: Day
  method: PaymentMethod
  employeeId: ID
  notes: string
  shiftId?: ID
  dentistId?: ID
  labCaseId?: ID
  movementId?: ID
}

export interface InventoryItem {
  id: ID
  code: string
  name: string
  category: string
  unit: string
  minQty: number
  price: number
  supplier: string
  expiry: Day | ''
  location: string
}

/** الكمية الحالية = مجموع الحركات */
export interface InventoryMovement {
  id: ID
  itemId: ID
  type: 'purchase' | 'usage' | 'adjust'
  delta: number
  at: Stamp
  employeeId: ID
  patientId?: ID
  dentistId?: ID
  unitCost?: number
  note: string
}

export type LabStatus = 'new' | 'sent' | 'in_progress' | 'ready' | 'received' | 'delivered'

export interface LaboratoryCase {
  id: ID
  number: string
  patientId: ID
  dentistId: ID
  lab: string
  caseType: string
  teeth: number[]
  sentAt: Day | ''
  expectedAt: Day | ''
  deliveredAt: Day | ''
  cost: number
  expenseId?: ID
  notes: string
  status: LabStatus
}

export interface Room { id: ID; name: string }

export interface ClinicSettings {
  clinicName: string
  logo: string
  address: string
  phone: string
  currency: 'EGP'
  dateFormat: 'long' | 'numeric'
  hours: { from: string; to: string; closedDays: number[] }
  defaultDuration: number
  rooms: Room[]
  registers: string[]
  methods: PaymentMethod[]
  appointmentTypes: string[]
  serviceCategories: string[]
  expenseCategories: string[]
  taxEnabled: boolean
  taxRate: number
  prefs: { density: 'comfortable' | 'compact'; reduceMotion: boolean }
}

export interface ActivityLog {
  id: ID
  at: Stamp
  type: 'patient' | 'appointment' | 'clinical' | 'plan' | 'billing' | 'shift' | 'expense' | 'inventory' | 'lab' | 'settings'
  text: string
  employeeId: ID
  link?: string
}

/** سجل فتح واتساب للمريض؛ لا يعني أن الرسالة أُرسلت فعلًا */
export interface MessageLog {
  id: ID
  patientId: ID
  kind: 'hello' | 'invoice' | 'payment' | 'appointment' | 'followUp' | 'care' | 'due' | 'lab'
  refId: ID
  at: Stamp
  employeeId: ID
}

export interface DB {
  version: number
  currentUserId: ID
  counters: Record<string, number>
  settings: ClinicSettings
  patients: Patient[]
  appointments: Appointment[]
  employees: Employee[]
  treatments: Treatment[]
  plans: TreatmentPlan[]
  visits: ClinicalVisit[]
  teeth: DentalToothCondition[]
  prescriptions: Prescription[]
  attachments: Attachment[]
  invoices: Invoice[]
  payments: Payment[]
  shifts: Shift[]
  transactions: ShiftTransaction[]
  expenses: Expense[]
  inventory: InventoryItem[]
  movements: InventoryMovement[]
  labCases: LaboratoryCase[]
  activity: ActivityLog[]
  messages: MessageLog[]
  readNotifications: string[]
}
