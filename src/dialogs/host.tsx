import type { ComponentType } from 'react'
import { closeDialog, useUI } from '../store/ui'
import type { DialogProps } from './open'
import { AppointmentForm, AppointmentView, EmployeeForm, PatientForm, WalkInForm } from './people'
import { CloseShiftForm, ExpenseForm, InvoiceForm, ItemForm, LabPayForm, MovementForm, OpenShiftForm, PaymentForm, StockForm } from './finance'
import { LabForm, PlanForm, RxForm, ServiceForm, UserSwitch } from './clinical'

const MAP: { [K in keyof DialogProps]: ComponentType<DialogProps[K] & { onClose: () => void }> } = {
  patient: PatientForm, appointment: AppointmentForm, appointmentView: AppointmentView, walkIn: WalkInForm, payment: PaymentForm, refund: (p) => <PaymentForm {...p} refund />, invoice: InvoiceForm, plan: PlanForm, rx: RxForm,
  openShift: OpenShiftForm, movement: MovementForm, closeShift: CloseShiftForm, expense: ExpenseForm, service: ServiceForm, employee: EmployeeForm, item: ItemForm, stock: StockForm, lab: LabForm, labPay: LabPayForm, user: UserSwitch,
}
export function DialogHost() {
  const list = useUI((s) => s.dialogs)
  return <>{list.map((d) => { const C = MAP[d.name as keyof DialogProps] as ComponentType<Record<string, unknown>>; return <C key={d.key} {...d.props} onClose={() => closeDialog(d.key)} /> })}</>
}
