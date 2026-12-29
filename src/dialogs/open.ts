import type { ID } from '../types'
import { pushDialog } from '../store/ui'

export interface DialogProps {
  patient: { id?: ID; phone?: string; onSaved?: (id: ID) => void }
  appointment: { id?: ID; patientId?: ID; dentistId?: ID; roomId?: ID; date?: string; start?: string }
  appointmentView: { id: ID }
  walkIn: { patientId?: ID }
  payment: { invoiceId: ID }
  refund: { invoiceId: ID }
  invoice: { id?: ID; patientId?: ID; dentistId?: ID; appointmentId?: ID }
  plan: { id?: ID; patientId?: ID; dentistId?: ID; onSaved?: (id: ID) => void }
  rx: { patientId: ID; dentistId?: ID; visitId?: ID }
  openShift: Record<string, never>
  movement: { shiftId: ID; direction: 'in' | 'out' }
  closeShift: { id: ID }
  expense: { id?: ID; category?: string; dentistId?: ID; amount?: number; description?: string }
  service: { id?: ID }
  employee: { id?: ID }
  item: { id?: ID }
  stock: { itemId?: ID; type: 'purchase' | 'usage' | 'adjust'; patientId?: ID; dentistId?: ID }
  lab: { id?: ID; patientId?: ID; dentistId?: ID }
  labPay: { id: ID }
  user: Record<string, never>
}
export const openDialog = <K extends keyof DialogProps>(name: K, props: DialogProps[K]) => pushDialog(name, props as Record<string, unknown>)
