import { BRAND } from '../lib/brand'
import type { ClinicSettings, Employee, Treatment } from '../types'
import { COMMISSION_CATEGORY, LAB_CATEGORY, METHODS, SUPPLIES_CATEGORY } from '../lib/status'

export const settings: ClinicSettings = {
  clinicName: BRAND,
  logo: '',
  address: 'عنوان تجريبي: شارع النيل، القاهرة',
  phone: '0190 000 0000',
  currency: 'EGP',
  dateFormat: 'long',
  hours: { from: '10:00', to: '22:00', closedDays: [] },
  defaultDuration: 30,
  rooms: [
    { id: 'rm_1', name: 'عيادة 1' }, { id: 'rm_2', name: 'عيادة 2' }, { id: 'rm_3', name: 'عيادة 3' },
    { id: 'rm_4', name: 'عيادة 4' }, { id: 'rm_5', name: 'غرفة الجراحة' },
  ],
  registers: ['الخزينة الرئيسية', 'خزينة الدور الثاني'],
  methods: [...METHODS],
  appointmentTypes: ['كشف', 'متابعة', 'جلسة علاج', 'استشارة', 'تنظيف وتجميل', 'جراحة', 'حالة طارئة'],
  serviceCategories: ['تشخيص', 'وقاية', 'علاج تحفظي', 'علاج الجذور', 'جراحة وزراعة', 'تركيبات', 'تجميل', 'لثة'],
  expenseCategories: ['رواتب', 'إيجار', 'كهرباء ومياه', SUPPLIES_CATEGORY, 'أدوات أسنان', LAB_CATEGORY, 'صيانة', 'تسويق', 'مصروفات إدارية', COMMISSION_CATEGORY, 'أخرى'],
  taxEnabled: false,
  taxRate: 14,
  prefs: { density: 'comfortable', reduceMotion: false },
}

const s = (id: string, name: string, category: string, price: number, minutes: number, description: string, toothResult?: Treatment['toothResult']): Treatment =>
  ({ id, name, category, price, minutes, description, active: true, ...(toothResult ? { toothResult } : {}) })

export const treatments: Treatment[] = [
  s('sv_exam', 'كشف واستشارة', 'تشخيص', 300, 30, 'فحص شامل للفم والأسنان ومناقشة الحالة مع المريض'),
  s('sv_xray', 'أشعة الأسنان', 'تشخيص', 200, 15, 'أشعة صغيرة حول الذروة لسن واحد'),
  s('sv_pano', 'أشعة بانوراما', 'تشخيص', 400, 15, 'صورة كاملة للفكين'),
  s('sv_clean', 'تنظيف الأسنان', 'وقاية', 800, 45, 'تنظيف وتلميع كامل'),
  s('sv_scale', 'إزالة الجير', 'وقاية', 700, 30, 'إزالة الترسبات الجيرية بالموجات فوق الصوتية'),
  s('sv_comp', 'حشو تجميلي', 'علاج تحفظي', 1200, 45, 'حشو كومبوزيت ضوئي بلون السن', 'filling'),
  s('sv_fill', 'حشو عادي', 'علاج تحفظي', 700, 30, 'حشو للأسنان الخلفية', 'filling'),
  s('sv_rct', 'علاج عصب', 'علاج الجذور', 2600, 75, 'تنظيف وحشو قنوات الجذر', 'root_canal'),
  s('sv_ext', 'خلع عادي', 'جراحة وزراعة', 600, 30, 'خلع بسيط تحت مخدر موضعي', 'extracted'),
  s('sv_sext', 'خلع جراحي', 'جراحة وزراعة', 2200, 60, 'خلع سن مدفون أو مكسور', 'extracted'),
  s('sv_impl', 'زراعة الأسنان', 'جراحة وزراعة', 14000, 90, 'زرعة واحدة شاملة الدعامة', 'implant'),
  s('sv_fixed', 'تركيبات ثابتة', 'تركيبات', 3800, 60, 'جسر ثابت، السعر للوحدة', 'crown'),
  s('sv_rem', 'تركيبات متحركة', 'تركيبات', 5200, 60, 'طقم جزئي أو كامل للفك الواحد'),
  s('sv_crown', 'تلبيسات', 'تركيبات', 4200, 60, 'تلبيسة زيركون لسن واحد', 'crown'),
  s('sv_white', 'تبييض الأسنان', 'تجميل', 3500, 60, 'جلسة تبييض بالعيادة'),
  s('sv_perio', 'علاج اللثة', 'لثة', 1300, 45, 'تنظيف عميق تحت اللثة لربع فك', 'perio'),
]

const staff = (id: string, name: string, role: Employee['role'], n: number, days: number[], from: string, to: string, extra: Partial<Employee> = {}): Employee =>
  ({ id, name, role, phone: `0190000${String(5000 + n)}`, email: `${id.replace('em_', '')}@harraniya.example`, active: true, schedule: { days, from, to }, ...extra })

const dentist = (id: string, name: string, n: number, specialty: string, room: string, days: number[], from: string, to: string, fee: number, rate: number) =>
  staff(id, name, 'dentist', n, days, from, to, { specialty, roomIds: [room], consultationFee: fee, commissionRate: rate })

const SAT_WED = [6, 0, 1, 2, 3, 4]
export const employees: Employee[] = [
  dentist('em_salma', 'د. سلمى الشاذلي', 1, 'علاج الجذور', 'rm_1', SAT_WED, '10:00', '16:00', 400, 35),
  dentist('em_karim', 'د. كريم أبو النجا', 2, 'علاج تحفظي وتجميلي', 'rm_2', SAT_WED, '10:00', '16:00', 350, 30),
  dentist('em_nour', 'د. نورهان الحديدي', 3, 'طب أسنان الأطفال', 'rm_4', SAT_WED, '10:00', '16:00', 350, 32),
  dentist('em_hazem', 'د. حازم المنياوي', 4, 'تركيبات الأسنان', 'rm_3', SAT_WED, '10:00', '16:00', 400, 30),
  dentist('em_tarek', 'د. طارق البنداري', 5, 'جراحة الفم والزراعة', 'rm_5', [6, 0, 1, 2, 3, 4, 5], '14:00', '22:00', 500, 40),
  dentist('em_yasmin', 'د. ياسمين العطار', 6, 'أمراض اللثة', 'rm_1', [6, 0, 1, 2, 3, 4, 5], '16:00', '22:00', 350, 32),
  dentist('em_omar', 'د. عمر الدسوقي', 7, 'ممارس عام', 'rm_2', [6, 0, 1, 2, 3, 4, 5], '16:00', '22:00', 300, 28),
  dentist('em_farida', 'د. فريدة الجوهري', 8, 'تجميل الأسنان', 'rm_3', [6, 0, 1, 2, 3, 5], '16:00', '22:00', 450, 35),
  staff('em_hoda', 'هدى عبد الجليل', 'receptionist', 9, SAT_WED, '10:00', '16:00'),
  staff('em_mina', 'مينا عزيز', 'receptionist', 10, [6, 0, 1, 2, 3, 4, 5], '16:00', '22:00'),
  staff('em_asmaa', 'أسماء الصاوي', 'assistant', 11, SAT_WED, '10:00', '16:00'),
  staff('em_mahmoud', 'محمود الخولي', 'assistant', 12, [6, 0, 1, 2, 3, 4, 5], '16:00', '22:00'),
  staff('em_reham', 'ريهام فوزي', 'accountant', 13, SAT_WED, '10:00', '17:00'),
  staff('em_sherif', 'شريف الألفي', 'manager', 14, SAT_WED, '10:00', '18:00'),
  staff('em_admin', 'مسؤول النظام', 'admin', 15, SAT_WED, '10:00', '18:00'),
]

export const inventorySeed: [code: string, name: string, category: string, unit: string, qty: number, min: number, price: number, supplier: string, expiryDays: number | null, location: string][] = [
  ['GLV-M', 'قفازات لاتكس مقاس M', 'وقاية', 'علبة', 46, 20, 180, 'المورد الأول', 540, 'مخزن أ – رف 1'],
  ['GLV-L', 'قفازات لاتكس مقاس L', 'وقاية', 'علبة', 12, 20, 180, 'المورد الأول', 540, 'مخزن أ – رف 1'],
  ['MSK-3', 'كمامات طبية 3 طبقات', 'وقاية', 'علبة', 38, 15, 75, 'المورد الأول', 700, 'مخزن أ – رف 1'],
  ['STR-POU', 'أكياس تعقيم', 'تعقيم', 'علبة', 24, 10, 260, 'المورد الثاني', 900, 'غرفة التعقيم'],
  ['STR-SOL', 'محلول تعقيم أدوات', 'تعقيم', 'لتر', 9, 6, 320, 'المورد الثاني', 40, 'غرفة التعقيم'],
  ['CMP-A2', 'كومبوزيت A2', 'حشوات', 'سرنجة', 18, 8, 650, 'المورد الثالث', 300, 'مخزن ب – رف 2'],
  ['CMP-A3', 'كومبوزيت A3', 'حشوات', 'سرنجة', 5, 8, 650, 'المورد الثالث', 260, 'مخزن ب – رف 2'],
  ['BND-01', 'مادة لاصقة Bonding', 'حشوات', 'زجاجة', 7, 4, 900, 'المورد الثالث', 22, 'ثلاجة المواد'],
  ['GIC-01', 'جلاس أيونومر', 'حشوات', 'عبوة', 11, 5, 480, 'المورد الثالث', 400, 'مخزن ب – رف 2'],
  ['ANS-02', 'مخدر موضعي', 'تخدير', 'علبة 50 أمبول', 14, 8, 750, 'المورد الثاني', 210, 'ثلاجة المواد'],
  ['NDL-27', 'إبر تخدير 27G', 'تخدير', 'علبة', 20, 10, 140, 'المورد الثاني', 800, 'مخزن أ – رف 3'],
  ['BUR-DI', 'سنابل ماسية', 'أدوات', 'قطعة', 85, 30, 35, 'المورد الرابع', null, 'مخزن ب – رف 1'],
  ['BUR-CB', 'سنابل كاربايد', 'أدوات', 'قطعة', 52, 25, 40, 'المورد الرابع', null, 'مخزن ب – رف 1'],
  ['IMP-SI', 'مادة طبع سيليكون', 'طبعات', 'عبوة', 6, 4, 1250, 'المورد الثالث', 190, 'مخزن ب – رف 3'],
  ['IMP-AL', 'ألجينات', 'طبعات', 'كيس', 16, 8, 210, 'المورد الثالث', 55, 'مخزن ب – رف 3'],
  ['END-FK', 'مبارد جذور K-File', 'علاج جذور', 'علبة', 22, 10, 160, 'المورد الرابع', null, 'مخزن ب – رف 1'],
  ['END-RT', 'مبارد روتاري', 'علاج جذور', 'علبة', 4, 5, 1100, 'المورد الرابع', null, 'مخزن ب – رف 1'],
  ['END-GP', 'جاتا بركا', 'علاج جذور', 'علبة', 19, 8, 130, 'المورد الرابع', 600, 'مخزن ب – رف 1'],
  ['CON-CR', 'لفائف قطن', 'مستهلكات', 'كيس', 33, 15, 60, 'المورد الأول', null, 'مخزن أ – رف 2'],
  ['CON-SE', 'ماصات لعاب', 'مستهلكات', 'كيس 100', 27, 12, 95, 'المورد الأول', null, 'مخزن أ – رف 2'],
  ['CON-BB', 'مرايل مرضى', 'مستهلكات', 'علبة', 14, 10, 220, 'المورد الأول', null, 'مخزن أ – رف 2'],
  ['WHT-KT', 'طقم تبييض عيادات', 'تجميل', 'طقم', 6, 3, 1500, 'المورد الثالث', 150, 'ثلاجة المواد'],
]
export const inventoryCategories = [...new Set(inventorySeed.map((i) => i[2]))]
