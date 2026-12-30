import type { DB } from '../types'
import { settings, treatments } from './catalog'

/** بداية نظيفة: كتالوج خدمات وقوائم جاهزة للتعديل، وبدون أي مرضى أو أموال أو موظفين تجريبيين */
export const createEmpty = (): DB => ({
  version: 1, currentUserId: 'em_owner', counters: {},
  settings: { ...structuredClone(settings), clinicName: '', address: '', phone: '', rooms: [{ id: 'rm_1', name: 'عيادة 1' }], registers: ['الخزينة الرئيسية'] },
  employees: [{ id: 'em_owner', name: 'مدير العيادة', role: 'admin', phone: '', email: '', active: true, schedule: { days: [6, 0, 1, 2, 3, 4], from: '10:00', to: '22:00' } }],
  treatments: structuredClone(treatments),
  patients: [], appointments: [], plans: [], visits: [], teeth: [], prescriptions: [], attachments: [], invoices: [], payments: [], shifts: [], transactions: [], expenses: [],
  inventory: [], movements: [], labCases: [], activity: [], messages: [], readNotifications: [],
})
