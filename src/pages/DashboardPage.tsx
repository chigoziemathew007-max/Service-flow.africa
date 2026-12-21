import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  Receipt,
  Briefcase,
  Wallet,
  BarChart3,
  UserCog,
  Globe,
  Share2,
  CreditCard,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Loader2,
  ArrowRight,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { formatDate, formatMoney } from '../lib/format';
import { useApp } from '../contexts/AppContext';
import type {
  BookingRequest,
  BusinessMember,
  BusinessService,
  Customer,
  CustomerPayment,
  Invoice,
  Job,
  Quotation,
} from '../types/models';
import { CustomersModule } from '../components/dashboard/CustomersModule';
import { DocumentsModule } from '../components/dashboard/DocumentsModule';
import { JobsModule } from '../components/dashboard/JobsModule';
import { FinanceAnalyticsModule } from '../components/dashboard/FinanceAnalyticsModule';
import { TeamBookingModule } from '../components/dashboard/TeamBookingModule';
import { BillingAffiliateSettingsModule } from '../components/dashboard/BillingAffiliateSettingsModule';
import { btnPrimary, btnSecondary, Modal, StatusText } from '../components/UiPrimitives';

type TabId =
  | 'overview'
  | 'customers'
  | 'quotations'
  | 'invoices'
  | 'jobs'
  | 'finance'
  | 'analytics'
  | 'team'
  | 'booking'
  | 'affiliate'
  | 'billing'
  | 'settings';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'quotations', label: 'Quotations', icon: FileText },
  { id: 'invoices', label: 'Invoices', icon: Receipt },
  { id: 'jobs', label: 'Jobs', icon: Briefcase },
  { id: 'finance', label: 'Payments', icon: Wallet },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'team', label: 'Team', icon: UserCog },
  { id: 'booking', label: 'Booking Page', icon: Globe },
  { id: 'affiliate', label: 'Affiliates', icon: Share2 },
  { id: 'billing', label: 'Billing', icon: CreditCard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function DashboardPage() {
  const {
    user,
    business,
    isAdmin,
    effectivePlanId,
    subscriptionExpired,
    inGracePeriod,
    daysRemaining,
    notify,
    navigate,
    logout,
    refreshWorkspace,
  } = useApp();

  const urlTab = new URLSearchParams(window.location.search).get('tab') as TabId | null;
  const [tab, setTab] = useState<TabId>(urlTab && NAV_ITEMS.some((i) => i.id === urlTab) ? urlTab : 'overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [tourOpen, setTourOpen] = useState(false);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [payments, setPayments] = useState<CustomerPayment[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [services, setServices] = useState<BusinessService[]>([]);
  const [bookings, setBookings] = useState<BookingRequest[]>([]);

  // First-time-only welcome tour (localStorage holds harmless UI dismissal flag)
  useEffect(() => {
    if (!business?.id || !user) return;
    const key = `sfa_tour_done_${business.id}`;
    try {
      if (!window.localStorage.getItem(key)) {
        setTourOpen(true);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [business?.id, user]);

  const dismissTour = () => {
    setTourOpen(false);
    if (business?.id) {
      try {
        window.localStorage.setItem(`sfa_tour_done_${business.id}`, '1');
      } catch {
        // Ignore
      }
    }
  };

  const selectTab = (next: TabId) => {
    setTab(next);
    setDrawerOpen(false);
    window.history.replaceState({}, '', `/dashboard?tab=${next}`);
  };

  const loadAllData = useCallback(async () => {
    if (!business?.id || !user) return;
    setLoadingData(true);
    try {
      const bizId = business.id;
      const [cSnap, qSnap, iSnap, jSnap, pSnap, mSnap, sSnap, bSnap] = await Promise.all([
        getDocs(query(collection(db, 'businesses', bizId, 'customers'), limit(200))),
        getDocs(query(collection(db, 'businesses', bizId, 'quotations'), limit(200))),
        getDocs(query(collection(db, 'businesses', bizId, 'invoices'), limit(200))),
        getDocs(query(collection(db, 'businesses', bizId, 'jobs'), limit(200))),
        getDocs(query(collection(db, 'businesses', bizId, 'payments'), limit(200))),
        getDocs(query(collection(db, 'businesses', bizId, 'members'), limit(100))),
        getDocs(query(collection(db, 'businesses', bizId, 'services'), limit(60))),
        getDocs(query(collection(db, 'bookings'), where('ownerId', '==', user.uid), limit(100))),
      ]);

      const sortNewest = <T extends { createdAt?: string }>(arr: T[]) =>
        arr.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

      setCustomers(sortNewest(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Customer) }))));
      setQuotations(sortNewest(qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Quotation) }))));
      setInvoices(sortNewest(iSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Invoice) }))));
      setJobs(sortNewest(jSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Job) }))));
      setPayments(sortNewest(pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as CustomerPayment) }))));
      setMembers(mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as BusinessMember) })));
      setServices(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as BusinessService) })));
      setBookings(sortNewest(bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as BookingRequest) }))));
    } catch (err) {
      console.error('Dashboard load error:', err);
      notify('Some workspace records could not be loaded. Refresh to retry.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [business?.id, user, notify]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    if (urlTab && NAV_ITEMS.some((i) => i.id === urlTab)) {
      setTab(urlTab);
    }
  }, [urlTab]);

  if (!business) {
    return (
      <div className="min-h-screen bg-[#f7f9f8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#dfe5e2] rounded-xl p-8 text-center">
          <h1 className="text-xl font-bold text-[#0f1f1b]">Finish setting up your workspace</h1>
          <p className="text-sm text-[#52605b] mt-2">Add your business name, category, and currency to access your dashboard.</p>
          <button type="button" onClick={() => navigate('/onboarding')} className={`${btnPrimary} mt-5`}>
            Complete Onboarding
          </button>
        </div>
      </div>
    );
  }

  const totalReceived = payments.reduce((s, p) => s + p.amount, 0);
  const outstandingTotal = invoices
    .filter((i) => i.status !== 'cancelled')
    .reduce((s, i) => s + Math.max(0, i.balanceDue), 0);
  const openJobs = jobs.filter((j) => j.status === 'Pending' || j.status === 'Scheduled' || j.status === 'In Progress');
  const newBookings = bookings.filter((b) => b.status === 'new');

  const handleRefreshAll = async () => {
    await refreshWorkspace();
    await loadAllData();
  };

  return (
    <div className="min-h-screen bg-[#f7f9f8] flex flex-col lg:flex-row overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 bg-[#0f1f1b] text-white shrink-0 sticky top-0 h-screen no-print">
        <div className="h-16 px-5 flex items-center border-b border-white/10">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display font-extrabold text-base tracking-tight truncate cursor-pointer"
          >
            ServiceFlow Africa
          </button>
        </div>

        <div className="px-4 py-3 border-b border-white/10">
          <p className="text-xs font-semibold truncate">{business.name}</p>
          <p className="text-[11px] text-emerald-300 capitalize mt-0.5">
            {effectivePlanId} plan · {business.currency}
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  active ? 'bg-[#047857] text-white' : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => navigate('/help')}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-white/75 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer mt-1"
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>Help Centre</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-white/10 rounded-lg cursor-pointer mt-2"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin Centre</span>
            </button>
          )}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-white/70 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-64 bg-[#0f1f1b] text-white flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
              <span className="font-display font-bold text-sm">ServiceFlow Africa</span>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-1 text-white/70">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      tab === item.id ? 'bg-[#047857] text-white' : 'text-white/80'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => navigate('/help')}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-white/80 rounded-lg"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Help Centre</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-amber-300 rounded-lg"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Admin Centre</span>
                </button>
              )}
            </nav>
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-white/75"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar (compact on mobile to respect 15% sticky cap) */}
        <header className="h-14 sm:h-16 bg-white border-b border-[#dfe5e2] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-[#111c18] rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-bold text-base text-[#0f1f1b] truncate">{business.name}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {effectivePlanId === 'free' && (
              <button
                type="button"
                onClick={() => selectTab('billing')}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065f46] rounded-lg whitespace-nowrap cursor-pointer"
              >
                Upgrade Plan
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-6xl w-full mx-auto">
          {/* Subscription Renewal / Grace Period Notice */}
          {(inGracePeriod || subscriptionExpired || (daysRemaining !== null && daysRemaining <= 7)) && (
            <div className="mb-5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
              <span className="inline-flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {inGracePeriod
                  ? 'Your renewal payment is past due. You are in a 3-day grace period — please complete payment to keep paid access.'
                  : subscriptionExpired
                  ? 'Your paid plan has expired. Your workspace is currently on Free limits.'
                  : `Your ${effectivePlanId} plan expires in ${daysRemaining} day(s). Renew voluntarily to keep paid features.`}
              </span>
              <button
                type="button"
                onClick={() => selectTab('billing')}
                className="font-semibold underline whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                Manage Billing
              </button>
            </div>
          )}

          {loadingData && tab === 'overview' ? (
            <div className="py-20 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#047857]" />
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#0f1f1b]">Workspace Overview</h2>
                    <p className="text-xs text-[#52605b] mt-0.5">
                      Live database summary for {business.name} · {business.category}
                    </p>
                  </div>

                  {/* 4 Real KPI Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                    <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                      <p className="text-xs text-[#52605b]">Recorded Revenue</p>
                      <p className="font-mono text-xl font-bold text-[#0f1f1b] mt-1">
                        {formatMoney(totalReceived, business.currency)}
                      </p>
                      <p className="text-xs text-[#7c8a85] mt-1">{payments.length} payment entries</p>
                    </div>
                    <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                      <p className="text-xs text-[#52605b]">Outstanding Invoices</p>
                      <p className="font-mono text-xl font-bold text-[#b45309] mt-1">
                        {formatMoney(outstandingTotal, business.currency)}
                      </p>
                      <p className="text-xs text-[#7c8a85] mt-1">
                        {invoices.filter((i) => i.balanceDue > 0 && i.status !== 'cancelled').length} awaiting payment
                      </p>
                    </div>
                    <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                      <p className="text-xs text-[#52605b]">Active Jobs</p>
                      <p className="font-mono text-xl font-bold text-[#047857] mt-1">{openJobs.length}</p>
                      <p className="text-xs text-[#7c8a85] mt-1">
                        {jobs.filter((j) => j.status === 'Completed').length} completed
                      </p>
                    </div>
                    <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                      <p className="text-xs text-[#52605b]">Customers</p>
                      <p className="font-mono text-xl font-bold text-[#0f1f1b] mt-1">{customers.length}</p>
                      <p className="text-xs text-[#7c8a85] mt-1">{newBookings.length} new booking requests</p>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                    <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Quick Actions</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { label: 'Add Customer', tab: 'customers' as TabId },
                        { label: 'Create Quotation', tab: 'quotations' as TabId },
                        { label: 'Create Invoice', tab: 'invoices' as TabId },
                        { label: 'Schedule Job', tab: 'jobs' as TabId },
                      ].map((a) => (
                        <button
                          key={a.label}
                          type="button"
                          onClick={() => selectTab(a.tab)}
                          className="flex items-center justify-between px-4 py-3 text-xs font-semibold text-[#0f1f1b] bg-[#f7f9f8] hover:bg-[#edf2ef] border border-[#dfe5e2] rounded-lg cursor-pointer"
                        >
                          <span>{a.label}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#047857]" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Contextual In-App Reminders */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                      <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Upcoming &amp; Open Jobs</h3>
                      {openJobs.length === 0 ? (
                        <p className="text-xs text-[#52605b]">No open jobs right now.</p>
                      ) : (
                        <div className="divide-y divide-[#edf2ef] text-xs">
                          {openJobs.slice(0, 5).map((j) => (
                            <div key={j.id} className="py-2.5 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-[#111c18]">{j.title}</p>
                                <p className="text-[#52605b]">{j.customerName} · {formatDate(j.scheduledDate)}</p>
                              </div>
                              <StatusText label={j.status} tone={j.status === 'In Progress' ? 'good' : 'warn'} />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                      <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Recent Booking Requests &amp; Unpaid Alerts</h3>
                      {newBookings.length === 0 && outstandingTotal === 0 ? (
                        <p className="text-xs text-[#52605b]">All caught up! Share your booking link or add invoices to track balances.</p>
                      ) : (
                        <div className="space-y-2.5 text-xs">
                          {newBookings.slice(0, 4).map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => selectTab('booking')}
                              className="w-full text-left flex justify-between py-2 border-b border-[#edf2ef] cursor-pointer"
                            >
                              <span><strong>New booking:</strong> {b.serviceName} ({b.customerName})</span>
                              <span className="text-[#047857] font-semibold">Review</span>
                            </button>
                          ))}
                          {invoices
                            .filter((i) => i.balanceDue > 0 && i.status !== 'cancelled')
                            .slice(0, 4)
                            .map((inv) => (
                              <button
                                key={inv.id}
                                type="button"
                                onClick={() => selectTab('invoices')}
                                className="w-full text-left flex justify-between py-2 border-b border-[#edf2ef] tabular-nums cursor-pointer"
                              >
                                <span><strong>{inv.invoiceNumber}</strong> · {inv.customerName}</span>
                                <span className="font-mono font-semibold text-[#b45309]">
                                  {formatMoney(inv.balanceDue, business.currency)}
                                </span>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'customers' && (
                <CustomersModule
                  business={business}
                  customers={customers}
                  invoices={invoices}
                  quotations={quotations}
                  jobs={jobs}
                  payments={payments}
                  onRefresh={handleRefreshAll}
                />
              )}

              {(tab === 'quotations' || tab === 'invoices') && (
                <DocumentsModule
                  mode={tab}
                  business={business}
                  customers={customers}
                  quotations={quotations}
                  invoices={invoices}
                  payments={payments}
                  onRefresh={handleRefreshAll}
                />
              )}

              {tab === 'jobs' && (
                <JobsModule
                  business={business}
                  jobs={jobs}
                  customers={customers}
                  members={members}
                  onRefresh={handleRefreshAll}
                />
              )}

              {(tab === 'finance' || tab === 'analytics') && (
                <FinanceAnalyticsModule
                  mode={tab}
                  business={business}
                  customers={customers}
                  invoices={invoices}
                  jobs={jobs}
                  payments={payments}
                  members={members}
                />
              )}

              {(tab === 'team' || tab === 'booking') && (
                <TeamBookingModule
                  mode={tab}
                  business={business}
                  members={members}
                  services={services}
                  bookings={bookings}
                  jobs={jobs}
                  onRefresh={handleRefreshAll}
                />
              )}

              {(tab === 'billing' || tab === 'affiliate' || tab === 'settings') && (
                <BillingAffiliateSettingsModule
                  mode={tab}
                  business={business}
                  customers={customers}
                  quotations={quotations}
                  invoices={invoices}
                  jobs={jobs}
                  payments={payments}
                  members={members}
                  services={services}
                  bookings={bookings}
                  onRefresh={handleRefreshAll}
                />
              )}
            </>
          )}
        </main>

        {/* Compact Mobile Bottom Navigation (4 primary tabs + Menu = stays well inside mobile thumb zone) */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-14 bg-white border-t border-[#dfe5e2] grid grid-cols-5 z-30 no-print">
          {[
            { id: 'overview' as TabId, label: 'Home', icon: LayoutDashboard },
            { id: 'customers' as TabId, label: 'Clients', icon: Users },
            { id: 'invoices' as TabId, label: 'Invoices', icon: Receipt },
            { id: 'jobs' as TabId, label: 'Jobs', icon: Briefcase },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                  active ? 'text-[#047857]' : 'text-[#52605b]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#52605b]"
          >
            <Menu className="w-4 h-4" />
            <span>More</span>
          </button>
        </nav>
      </div>

      {/* First-Time-Only Welcome Tour */}
      <Modal
        open={tourOpen}
        title={`Welcome to ServiceFlow Africa`}
        subtitle="Quick 3-step guide to start getting paid faster"
        onClose={dismissTour}
      >
        <div className="space-y-4 text-sm text-[#35443f]">
          <div className="space-y-3">
            <div className="p-3.5 bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg">
              <p className="font-bold text-[#0f1f1b]">1. Add your first customer</p>
              <p className="text-xs text-[#52605b] mt-0.5">Save customer phone numbers and addresses in the Customers CRM.</p>
            </div>
            <div className="p-3.5 bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg">
              <p className="font-bold text-[#0f1f1b]">2. Send a quotation or invoice</p>
              <p className="text-xs text-[#52605b] mt-0.5">Auto-numbered documents calculate totals and include your own bank instructions.</p>
            </div>
            <div className="p-3.5 bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg">
              <p className="font-bold text-[#0f1f1b]">3. Share your booking link</p>
              <p className="text-xs text-[#52605b] mt-0.5">Upgrade when ready to publish your booking page, PDF exports, and full analytics.</p>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={dismissTour} className={btnSecondary}>Skip Tour</button>
            <button
              type="button"
              onClick={() => {
                dismissTour();
                selectTab('customers');
              }}
              className={btnPrimary}
            >
              Add First Customer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
