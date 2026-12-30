import { Component, lazy, type ReactNode } from 'react'
import { HashRouter, MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Gate, useGate } from './components/Gate'
import { InstallPrompt } from './components/InstallPrompt'
import { Layout, PrintHost } from './components/Layout'
import { Button, ConfirmHost, Empty, Toasts } from './components/ui'
import { DialogHost } from './dialogs/host'
import { IS_PREVIEW } from './lib/env'
import { homeOf } from './nav'
import { useCurrentUser } from './store/db'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Reception = lazy(() => import('./pages/Reception'))
const Patients = lazy(() => import('./pages/Patients'))
const PatientProfile = lazy(() => import('./pages/PatientProfile'))
const Appointments = lazy(() => import('./pages/Appointments'))
const FollowUps = lazy(() => import('./pages/FollowUps'))
const Staff = lazy(() => import('./pages/Staff'))
const StaffProfile = lazy(() => import('./pages/Staff').then((m) => ({ default: m.StaffProfile })))
const Clinical = lazy(() => import('./pages/Clinical'))
const VisitPage = lazy(() => import('./pages/Clinical').then((m) => ({ default: m.VisitPage })))
const OdontogramPage = lazy(() => import('./pages/OdontogramPage'))
const Plans = lazy(() => import('./pages/Plans'))
const PlanPage = lazy(() => import('./pages/Plans').then((m) => ({ default: m.PlanPage })))
const Services = lazy(() => import('./pages/Services'))
const Billing = lazy(() => import('./pages/Billing'))
const InvoicePage = lazy(() => import('./pages/Billing').then((m) => ({ default: m.InvoicePage })))
const Shifts = lazy(() => import('./pages/Shifts'))
const ShiftPage = lazy(() => import('./pages/Shifts').then((m) => ({ default: m.ShiftPage })))
const Accounting = lazy(() => import('./pages/Accounting'))
const Inventory = lazy(() => import('./pages/Inventory'))
const Lab = lazy(() => import('./pages/Lab'))
const Reports = lazy(() => import('./pages/Reports'))
const SettingsPage = lazy(() => import('./pages/Settings'))

class Boundary extends Component<{ children: ReactNode; at: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error) { console.error(error) }
  componentDidUpdate(p: { at: string }) { if (p.at !== this.props.at && this.state.error) this.setState({ error: null }) }
  render() {
    return this.state.error ? <Empty title="تعذّر عرض هذه الصفحة" body={`بياناتك محفوظة في الجلسة. أعد تحميل الصفحة أو انتقل لقسم آخر. (${this.state.error.message})`} action={<Button onClick={() => location.reload()}>إعادة التحميل</Button>} /> : this.props.children
  }
}
function Shell() {
  const at = useLocation().pathname
  const { role } = useCurrentUser()
  const gate = useGate()
  return <>
    {gate.showApp && <div inert={gate.phase !== 'gone'}><Layout><Boundary at={at}><Routes>
      <Route path="/" element={role === 'assistant' ? <Navigate to={homeOf(role)} replace /> : <Dashboard />} />
      <Route path="/reception" element={<Reception />} />
      <Route path="/patients" element={<Patients />} /><Route path="/patients/:id" element={<PatientProfile />} />
      <Route path="/appointments" element={<Appointments />} />
      <Route path="/followups" element={<FollowUps />} />
      <Route path="/staff" element={<Staff />} /><Route path="/staff/:id" element={<StaffProfile />} />
      <Route path="/clinical" element={<Clinical />} /><Route path="/clinical/:id" element={<VisitPage />} />
      <Route path="/odontogram" element={<OdontogramPage />} />
      <Route path="/plans" element={<Plans />} /><Route path="/plans/:id" element={<PlanPage />} />
      <Route path="/services" element={<Services />} />
      <Route path="/billing" element={<Billing />} /><Route path="/billing/:id" element={<InvoicePage />} />
      <Route path="/shifts" element={<Shifts />} /><Route path="/shifts/:id" element={<ShiftPage />} />
      <Route path="/accounting" element={<Accounting />} />
      <Route path="/inventory" element={<Inventory />} />
      <Route path="/lab" element={<Lab />} />
      <Route path="/reports" element={<Reports />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Empty title="الصفحة غير موجودة" action={<Button onClick={() => { location.hash = '#/' }}>الرئيسية</Button>} />} />
    </Routes></Boundary></Layout></div>}
    {gate.phase !== 'gone' && <Gate phase={gate.phase} ready={gate.ready} />}
    <DialogHost /><PrintHost /><InstallPrompt /><ConfirmHost /><Toasts />
  </>
}
const Router = IS_PREVIEW ? MemoryRouter : HashRouter
export const App = () => <Router><Shell /></Router>
