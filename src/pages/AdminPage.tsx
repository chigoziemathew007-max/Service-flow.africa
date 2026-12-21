import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Loader2, ShieldCheck, Activity, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { estimatePaystackFeeNgn, PLANS } from '../lib/plans';
import { formatDate, formatMoney, friendlyFirestoreMessage } from '../lib/format';
import { useApp } from '../contexts/AppContext';
import type {
  AdminConfig,
  Affiliate,
  AuditLog,
  Business,
  PlatformConfig,
  Referral,
  RefundRequest,
  SubscriptionRecord,
  SupportTicket,
  SystemEvent,
  UserProfile,
  WithdrawalRequest,
} from '../types/models';
import { btnPrimary, btnSecondary, FieldLabel, inputClass, StatusText } from '../components/UiPrimitives';

type AdminTab = 'overview' | 'businesses' | 'subscriptions' | 'affiliates' | 'support' | 'refunds' | 'health' | 'settings' | 'logs';
type DateRange = 'today' | '7d' | '30d' | 'all';

interface ServerHealthPayload {
  ok: boolean;
  uptimeSeconds: number;
  paystackConfigured: boolean;
  paystackMode: string;
  firebaseConfigured?: boolean;
  standaloneWebhookAdminConfigured?: boolean;
  processedReferencesCount: number;
  analyticsCounts: Record<string, number>;
  recentServerEvents: { timestamp: string; category: string; severity: string; message: string }[];
}

export function AdminPage() {
  const { user, isAdmin, navigate, notify } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dateRange, setDateRange] = useState<DateRange>('30d');
  const [loading, setLoading] = useState(true);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [refunds, setRefunds] = useState<RefundRequest[]>([]);
  const [systemEvents, setSystemEvents] = useState<SystemEvent[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [serverHealth, setServerHealth] = useState<ServerHealthPayload | null>(null);

  const [supportEmail, setSupportEmail] = useState('support@serviceflowafrica.com');
  const [supportPhone, setSupportPhone] = useState('');
  const [supportWhatsApp, setSupportWhatsApp] = useState('');
  const [foundingLimit, setFoundingLimit] = useState(100);
  const [foundingClaimed, setFoundingClaimed] = useState(0);
  const [defaultCommRate, setDefaultCommRate] = useState(15);
  const [autoTransfersFlag, setAutoTransfersFlag] = useState(false);
  const [capabilities, setCapabilities] = useState<{
    configured: boolean;
    transfersSupported: boolean;
    refundsSupported: boolean;
    reason: string;
  } | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const writeAudit = async (action: string, targetId: string, targetType: string, details: string) => {
    if (!user) return;
    const id = `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: AuditLog = {
      actorUid: user.uid,
      actorEmail: user.email || '',
      action,
      targetId,
      targetType,
      details,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'auditLogs', id), entry).catch(() => {});
  };

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [uSnap, bSnap, sSnap, aSnap, rSnap, wSnap, tSnap, rfSnap, evSnap, lSnap, cfgSnap, adminCfgSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(200))),
        getDocs(query(collection(db, 'businesses'), limit(200))),
        getDocs(query(collection(db, 'subscriptions'), limit(300))),
        getDocs(query(collection(db, 'affiliates'), limit(100))),
        getDocs(query(collection(db, 'referrals'), limit(200))),
        getDocs(query(collection(db, 'withdrawals'), limit(100))),
        getDocs(query(collection(db, 'supportTickets'), limit(100))),
        getDocs(query(collection(db, 'refundRequests'), limit(100))),
        getDocs(query(collection(db, 'systemEvents'), limit(100))),
        getDocs(query(collection(db, 'auditLogs'), limit(100))),
        getDoc(doc(db, 'platformConfig', 'settings')),
        getDoc(doc(db, 'adminConfig', 'settings')).catch(() => null),
      ]);

      setUsers(uSnap.docs.map((d) => d.data() as UserProfile));
      setBusinesses(bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Business) })));
      setSubscriptions(sSnap.docs.map((d) => ({ id: d.id, ...(d.data() as SubscriptionRecord) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setAffiliates(aSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Affiliate) })));
      setReferrals(rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Referral) })));
      setWithdrawals(wSnap.docs.map((d) => ({ id: d.id, ...(d.data() as WithdrawalRequest) })));
      setTickets(tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as SupportTicket) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setRefunds(rfSnap.docs.map((d) => ({ id: d.id, ...(d.data() as RefundRequest) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setSystemEvents(evSnap.docs.map((d) => ({ id: d.id, ...(d.data() as SystemEvent) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setLogs(lSnap.docs.map((d) => ({ id: d.id, ...(d.data() as AuditLog) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));

      if (cfgSnap.exists()) {
        const cfg = cfgSnap.data() as PlatformConfig;
        setSupportEmail(cfg.supportEmail || '');
        setSupportPhone(cfg.supportPhone || '');
        setSupportWhatsApp(cfg.supportWhatsApp || '');
        setFoundingLimit(cfg.foundingOfferLimit ?? 100);
        setFoundingClaimed(cfg.foundingOfferClaimed ?? 0);
      }

      if (adminCfgSnap && adminCfgSnap.exists()) {
        const ac = adminCfgSnap.data() as AdminConfig;
        setDefaultCommRate(ac.defaultAffiliateCommissionRate ?? 15);
        setAutoTransfersFlag(Boolean(ac.autoTransfersEnabled));
      }

      fetch('/api/system-health')
        .then((r) => r.json())
        .then((d) => setServerHealth(d))
        .catch(() => setServerHealth(null));
      fetch('/api/paystack/capabilities')
        .then((r) => r.json())
        .then((d) => setCapabilities(d))
        .catch(() => setCapabilities(null));
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, notify]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  // Real database-driven financial aggregations
  const metrics = useMemo(() => {
    const now = Date.now();
    const dayMs = 86400_000;
    const rangeCutoff =
      dateRange === 'today' ? now - dayMs : dateRange === '7d' ? now - 7 * dayMs : dateRange === '30d' ? now - 30 * dayMs : 0;

    const verifiedSubs = subscriptions.filter((s) => s.verifiedByServer && s.status === 'success');
    const inRange = (iso: string) => new Date(iso).getTime() >= rangeCutoff;

    const totalVerifiedGross = verifiedSubs.reduce((s, x) => s + x.amountNgn, 0);
    const revToday = verifiedSubs.filter((x) => now - new Date(x.createdAt).getTime() <= dayMs).reduce((s, x) => s + x.amountNgn, 0);
    const revWeek = verifiedSubs.filter((x) => now - new Date(x.createdAt).getTime() <= 7 * dayMs).reduce((s, x) => s + x.amountNgn, 0);
    const revMonth = verifiedSubs.filter((x) => now - new Date(x.createdAt).getTime() <= 30 * dayMs).reduce((s, x) => s + x.amountNgn, 0);
    const rangeGross = verifiedSubs.filter((x) => inRange(x.createdAt)).reduce((s, x) => s + x.amountNgn, 0);

    const estFees = verifiedSubs.filter((x) => inRange(x.createdAt)).reduce((s, x) => s + estimatePaystackFeeNgn(x.amountNgn), 0);
    const refundsTotal = subscriptions.filter((x) => x.status === 'refunded' && inRange(x.createdAt)).reduce((s, x) => s + x.amountNgn, 0);
    const commissionsTotal = referrals.filter((r) => r.status !== 'ineligible').reduce((s, x) => s + x.commissionAmountNgn, 0);
    const pendingTotal = subscriptions.filter((x) => x.status === 'pending').reduce((s, x) => s + x.amountNgn, 0);
    const failedCount = subscriptions.filter((x) => x.status === 'failed' || x.status === 'abandoned').length;

    const activeSubs = businesses.filter((b) => b.planId !== 'free' && b.subscriptionStatus === 'active' && !b.suspended);
    const projectedMonthly = activeSubs.reduce((s, b) => {
      if (b.cancelAtPeriodEnd || b.planId === 'founding') return s;
      return s + (PLANS[b.planId]?.priceNgn || 0);
    }, 0);

    const newRegsInRange = users.filter((u) => inRange(u.createdAt)).length;
    const cancellations = businesses.filter((b) => b.cancelAtPeriodEnd || b.subscriptionStatus === 'cancelled').length;
    const consistencyIssues = businesses.filter((b) => {
      if (b.planId === 'free' || b.subscriptionStatus !== 'active' || !b.subscriptionExpiresAt) return false;
      return new Date(b.subscriptionExpiresAt).getTime() < now;
    });

    const directRevenue = verifiedSubs
      .filter((x) => !x.referredByCode || x.isDirectCustomer === true)
      .reduce((s, x) => s + x.amountNgn, 0);
    const affiliateGrossRevenue = verifiedSubs
      .filter((x) => Boolean(x.referredByCode) && x.isDirectCustomer !== true)
      .reduce((s, x) => s + x.amountNgn, 0);
    const outstandingPayouts = withdrawals
      .filter((w) => w.status === 'pending' || w.status === 'approved')
      .reduce((s, w) => s + w.amountNgn, 0);

    return {
      totalVerifiedGross,
      directRevenue,
      affiliateGrossRevenue,
      outstandingPayouts,
      revToday,
      revWeek,
      revMonth,
      rangeGross,
      estFees,
      refundsTotal,
      netRevenue: Math.max(0, rangeGross - estFees - refundsTotal - commissionsTotal),
      commissionsTotal,
      pendingTotal,
      failedCount,
      successfulTxCount: verifiedSubs.length,
      activeSubscribers: activeSubs.length,
      projectedMonthly,
      newRegsInRange,
      cancellations,
      consistencyIssues,
    };
  }, [subscriptions, businesses, referrals, users, withdrawals, dateRange]);

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#f7f9f8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#dfe5e2] rounded-xl p-8 text-center">
          <ShieldCheck className="w-10 h-10 text-red-700 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-[#0f1f1b]">Administrator access required</h1>
          <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
            This owner control centre is protected using verified administrator identity rules.
          </p>
          <button type="button" onClick={() => navigate('/dashboard')} className={`${btnPrimary} mt-5`}>
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const toggleSuspendBusiness = async (biz: Business) => {
    if (!biz.id) return;
    try {
      const next = !biz.suspended;
      const expired = biz.subscriptionExpiresAt && new Date(biz.subscriptionExpiresAt).getTime() < Date.now();
      const restoredStatus = biz.planId === 'free' ? 'free' : expired ? 'expired' : 'active';
      await updateDoc(doc(db, 'businesses', biz.id), {
        suspended: next,
        subscriptionStatus: next ? 'suspended' : restoredStatus,
        updatedAt: new Date().toISOString(),
      });
      await writeAudit(next ? 'SUSPEND_BUSINESS' : 'RESTORE_BUSINESS', biz.id, 'business', biz.name);
      notify(`${biz.name} ${next ? 'suspended' : 'restored'}.`, 'success');
      await loadAdminData();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const updateAffiliateStatus = async (aff: Affiliate, status: 'approved' | 'suspended') => {
    try {
      await updateDoc(doc(db, 'affiliates', aff.uid), { status, updatedAt: new Date().toISOString() });
      await writeAudit(`AFFILIATE_${status.toUpperCase()}`, aff.uid, 'affiliate', aff.email);
      notify(`Affiliate ${status}.`, 'success');
      await loadAdminData();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const updateWithdrawalStatus = async (w: WithdrawalRequest, status: 'approved' | 'paid' | 'rejected') => {
    if (!w.id) return;
    try {
      await updateDoc(doc(db, 'withdrawals', w.id), {
        status,
        ...(status === 'paid' ? { payoutMethod: 'manual_bank_transfer' } : {}),
        updatedAt: new Date().toISOString(),
      });
      await writeAudit(`WITHDRAWAL_${status.toUpperCase()}`, w.id, 'withdrawal', `${w.affiliateEmail} ₦${w.amountNgn}`);
      notify(`Withdrawal marked ${status}.`, 'success');
      await loadAdminData();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const resolveTicket = async (t: SupportTicket, status: 'resolved' | 'in_review' | 'closed') => {
    if (!t.id) return;
    try {
      const reply = (replyDrafts[t.id] ?? t.adminReply ?? '').trim();
      await updateDoc(doc(db, 'supportTickets', t.id), {
        status,
        adminReply: reply,
        updatedAt: new Date().toISOString(),
      });
      await writeAudit(`TICKET_${status.toUpperCase()}`, t.id, 'supportTicket', t.subject);
      notify(`Ticket marked ${status}.`, 'success');
      await loadAdminData();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const updateRefund = async (r: RefundRequest, status: 'approved' | 'rejected' | 'processed') => {
    if (!r.id) return;
    try {
      await updateDoc(doc(db, 'refundRequests', r.id), { status, updatedAt: new Date().toISOString() });
      await writeAudit(`REFUND_${status.toUpperCase()}`, r.id, 'refundRequest', `${r.reference} ₦${r.amountNgn}`);
      notify(`Refund request marked ${status}.`, 'success');
      await loadAdminData();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cfg: PlatformConfig = {
        supportEmail: supportEmail.trim(),
        supportPhone: supportPhone.trim(),
        supportWhatsApp: supportWhatsApp.trim(),
        foundingOfferLimit: Math.max(0, Number(foundingLimit)),
        foundingOfferClaimed: Math.max(0, Number(foundingClaimed)),
        updatedAt: new Date().toISOString(),
      };
      const adminCfg: AdminConfig = {
        defaultAffiliateCommissionRate: Math.min(50, Math.max(0, Number(defaultCommRate))),
        autoTransfersEnabled: autoTransfersFlag,
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'platformConfig', 'settings'), cfg);
      await setDoc(doc(db, 'adminConfig', 'settings'), adminCfg);
      await writeAudit('UPDATE_PLATFORM_CONFIG', 'settings', 'platformConfig', `${cfg.supportEmail} | comm=${adminCfg.defaultAffiliateCommissionRate}%`);
      notify('Platform and confidential commission settings saved.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f9f8]">
      <header className="bg-[#0f1f1b] text-white h-16 px-4 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate('/dashboard')} className="text-white/75 hover:text-white cursor-pointer">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="font-display font-bold text-base">ServiceFlow Owner &amp; Admin Centre</span>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={loadAdminData} className="p-2 text-white/75 hover:text-white cursor-pointer" title="Refresh data">
            <RefreshCw className="w-4 h-4" />
          </button>
          <span className="text-xs text-emerald-300 truncate hidden sm:inline">{user?.email}</span>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#edf2ef] rounded-lg overflow-x-auto no-scrollbar w-full md:w-fit">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'businesses', label: 'Businesses' },
                { id: 'subscriptions', label: 'Billing' },
                { id: 'affiliates', label: 'Affiliates' },
                { id: 'support', label: `Tickets (${tickets.filter((t) => t.status === 'open').length})` },
                { id: 'refunds', label: `Refunds (${refunds.filter((r) => r.status === 'pending').length})` },
                { id: 'health', label: 'System Health' },
                { id: 'settings', label: 'Config' },
                { id: 'logs', label: 'Audit' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  tab === t.id ? 'bg-white text-[#0f1f1b] shadow-sm' : 'text-[#52605b]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <div className="inline-flex items-center gap-1 p-1 bg-[#edf2ef] rounded-lg self-start">
              {(['today', '7d', '30d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setDateRange(r)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer uppercase ${
                    dateRange === r ? 'bg-white text-[#0f1f1b] shadow-sm' : 'text-[#52605b]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#047857]" /></div>
        ) : (
          <>
            {tab === 'overview' && (
              <div className="space-y-6">
                {/* Automated Critical Alerts */}
                {(!serverHealth?.paystackConfigured ||
                  metrics.failedCount > 0 ||
                  metrics.consistencyIssues.length > 0 ||
                  refunds.some((r) => r.status === 'pending') ||
                  tickets.some((t) => t.status === 'open')) && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 space-y-1">
                    <p className="font-bold inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Automated Critical Alerts
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 pl-1">
                      {!serverHealth?.paystackConfigured && (
                        <li>Paystack secret key is missing on the server — paid checkout cannot process until configured.</li>
                      )}
                      {metrics.failedCount > 0 && <li>{metrics.failedCount} failed or abandoned subscription transaction(s).</li>}
                      {metrics.consistencyIssues.length > 0 && (
                        <li>{metrics.consistencyIssues.length} active subscription(s) passed their expiry date.</li>
                      )}
                      {refunds.some((r) => r.status === 'pending') && (
                        <li>{refunds.filter((r) => r.status === 'pending').length} refund request(s) awaiting manual verification.</li>
                      )}
                      {tickets.some((t) => t.status === 'open') && (
                        <li>{tickets.filter((t) => t.status === 'open').length} open unresolved support ticket(s).</li>
                      )}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                    <p className="text-xs text-[#52605b]">Verified Gross Revenue (All-Time)</p>
                    <p className="font-mono text-xl font-bold text-[#15803d] mt-1">{formatMoney(metrics.totalVerifiedGross, 'NGN')}</p>
                    <p className="text-xs text-[#7c8a85] mt-1">{metrics.successfulTxCount} verified Paystack tx</p>
                  </div>
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                    <p className="text-xs text-[#52605b]">Direct Customer Revenue (100%)</p>
                    <p className="font-mono text-xl font-bold text-[#0f1f1b] mt-1">{formatMoney(metrics.directRevenue, 'NGN')}</p>
                    <p className="text-xs text-[#7c8a85] mt-1">Zero affiliate commission owed</p>
                  </div>
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                    <p className="text-xs text-[#52605b]">Affiliate-Generated Revenue</p>
                    <p className="font-mono text-xl font-bold text-[#047857] mt-1">{formatMoney(metrics.affiliateGrossRevenue, 'NGN')}</p>
                    <p className="text-xs text-[#7c8a85] mt-1">Commissions: {formatMoney(metrics.commissionsTotal, 'NGN')}</p>
                  </div>
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                    <p className="text-xs text-[#52605b]">Outstanding Payouts</p>
                    <p className="font-mono text-xl font-bold text-[#b45309] mt-1">{formatMoney(metrics.outstandingPayouts, 'NGN')}</p>
                    <p className="text-xs text-[#7c8a85] mt-1">Pending / approved unpaid</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
                  {[
                    { label: 'Today', val: formatMoney(metrics.revToday, 'NGN') },
                    { label: 'This Week', val: formatMoney(metrics.revWeek, 'NGN') },
                    { label: 'This Month', val: formatMoney(metrics.revMonth, 'NGN') },
                    { label: 'Active Paid Subs', val: String(metrics.activeSubscribers) },
                    { label: `New Users (${dateRange})`, val: String(metrics.newRegsInRange) },
                    { label: 'Projected MRR', val: formatMoney(metrics.projectedMonthly, 'NGN') },
                  ].map((item) => (
                    <div key={item.label} className="bg-white border border-[#dfe5e2] rounded-lg p-3.5">
                      <p className="text-[11px] text-[#52605b]">{item.label}</p>
                      <p className="font-mono text-base font-bold text-[#0f1f1b] mt-0.5">{item.val}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs tabular-nums">
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                    <p className="font-bold text-[#0f1f1b]">Net Revenue ({dateRange})</p>
                    <p className="font-mono text-lg font-bold mt-1">{formatMoney(metrics.netRevenue, 'NGN')}</p>
                    <p className="text-[#7c8a85] mt-0.5">After est. fees ({formatMoney(metrics.estFees, 'NGN')}), refunds &amp; commissions.</p>
                  </div>
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                    <p className="font-bold text-[#0f1f1b]">Pending / Unverified</p>
                    <p className="font-mono text-lg font-bold text-[#b45309] mt-1">{formatMoney(metrics.pendingTotal, 'NGN')}</p>
                    <p className="text-[#7c8a85] mt-0.5">{metrics.failedCount} failed / abandoned · {metrics.cancellations} cancelling.</p>
                  </div>
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                    <p className="font-bold text-[#0f1f1b]">Refunds Recorded ({dateRange})</p>
                    <p className="font-mono text-lg font-bold text-[#b91c1c] mt-1">{formatMoney(metrics.refundsTotal, 'NGN')}</p>
                    <p className="text-[#7c8a85] mt-0.5">{refunds.filter((r) => r.status === 'pending').length} refund review(s) pending.</p>
                  </div>
                </div>
              </div>
            )}

            {tab === 'businesses' && (
              <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2] text-xs font-semibold text-[#52605b]">
                        <th className="py-3 px-4">Business</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Plan</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf2ef]">
                      {businesses.map((b) => (
                        <tr key={b.id}>
                          <td className="py-3 px-4">
                            <p className="font-semibold">{b.name}</p>
                            <p className="text-xs text-[#52605b]">{b.email} · {b.country}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#52605b]">{b.category}</td>
                          <td className="py-3 px-4 text-xs font-semibold capitalize">{b.planId}{b.cancelAtPeriodEnd ? ' (cancelling)' : ''}</td>
                          <td className="py-3 px-4">
                            <StatusText label={b.suspended ? 'Suspended' : b.subscriptionStatus} tone={b.suspended ? 'bad' : 'good'} />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button type="button" onClick={() => toggleSuspendBusiness(b)} className={btnSecondary}>
                              {b.suspended ? 'Restore' : 'Suspend'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'subscriptions' && (
              <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2] font-semibold text-[#52605b]">
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Plan</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Verified</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf2ef]">
                      {subscriptions.length === 0 ? (
                        <tr><td colSpan={6} className="p-6 text-center text-[#52605b]">No subscription transactions yet.</td></tr>
                      ) : (
                        subscriptions.map((s) => (
                          <tr key={s.id || s.reference}>
                            <td className="py-3 px-4 font-mono">{s.reference}</td>
                            <td className="py-3 px-4 capitalize">{s.planId}</td>
                            <td className="py-3 px-4 text-right font-mono">{formatMoney(s.amountNgn, 'NGN')}</td>
                            <td className="py-3 px-4">{s.verifiedByServer ? 'Yes' : 'No'}</td>
                            <td className="py-3 px-4"><StatusText label={s.status} tone={s.status === 'success' ? 'good' : s.status === 'pending' ? 'warn' : 'bad'} /></td>
                            <td className="py-3 px-4 text-right">{formatDate(s.createdAt)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'affiliates' && (
              <div className="space-y-6">
                <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                  <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Affiliate Accounts ({affiliates.length}) · Referrals ({referrals.length})</h3>
                  {affiliates.length === 0 ? (
                    <p className="text-xs text-[#52605b]">No affiliate applications yet.</p>
                  ) : (
                    <div className="divide-y divide-[#edf2ef] text-sm">
                      {affiliates.map((a) => (
                        <div key={a.uid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold">{a.name} <span className="font-mono text-xs text-[#52605b]">({a.code})</span></p>
                            <p className="text-xs text-[#52605b]">{a.email} · {a.commissionRate}% · Earned: {formatMoney(a.totalEarnedNgn, 'NGN')}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusText label={a.status} tone={a.status === 'approved' ? 'good' : a.status === 'pending' ? 'warn' : 'bad'} />
                            {a.status !== 'approved' && <button type="button" onClick={() => updateAffiliateStatus(a, 'approved')} className={btnPrimary}>Approve</button>}
                            {a.status !== 'suspended' && <button type="button" onClick={() => updateAffiliateStatus(a, 'suspended')} className={btnSecondary}>Suspend</button>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {capabilities && (
                  <div className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-xl p-4 text-xs text-[#35443f]">
                    <p className="font-bold text-[#0f1f1b]">
                      Paystack Transfer &amp; Refund Permissions:{' '}
                      <span className={capabilities.transfersSupported ? 'text-[#15803d]' : 'text-[#b45309]'}>
                        {capabilities.transfersSupported ? 'Automated Transfers Enabled' : 'Manual Payout Confirmation Required'}
                      </span>
                    </p>
                    <p className="mt-1">{capabilities.reason}</p>
                  </div>
                )}

                <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                  <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Withdrawal Requests ({withdrawals.length})</h3>
                  {withdrawals.length === 0 ? (
                    <p className="text-xs text-[#52605b]">No withdrawal requests pending.</p>
                  ) : (
                    <div className="divide-y divide-[#edf2ef] text-xs">
                      {withdrawals.map((w) => (
                        <div key={w.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold">{w.affiliateEmail} · {formatMoney(w.amountNgn, 'NGN')}</p>
                            <p className="text-[#52605b]">{w.bankName} · {w.accountNumber} ({w.accountName})</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusText label={w.status} tone={w.status === 'paid' ? 'good' : w.status === 'pending' ? 'warn' : 'bad'} />
                            {w.status === 'pending' && (
                              <>
                                <button type="button" onClick={() => updateWithdrawalStatus(w, 'paid')} className="px-3 py-1.5 bg-[#047857] text-white font-semibold rounded cursor-pointer">Mark Paid</button>
                                <button type="button" onClick={() => updateWithdrawalStatus(w, 'rejected')} className="px-3 py-1.5 border border-[#cfd7d3] font-semibold rounded cursor-pointer">Reject</button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'support' && (
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#0f1f1b]">Unresolved &amp; Tracked Support Tickets ({tickets.length})</h3>
                {tickets.length === 0 ? (
                  <p className="text-xs text-[#52605b]">No support tickets submitted yet.</p>
                ) : (
                  <div className="divide-y divide-[#edf2ef] space-y-4">
                    {tickets.map((t) => (
                      <div key={t.id} className="pt-4 first:pt-0 space-y-2 text-xs">
                        <div className="flex flex-wrap justify-between gap-2">
                          <div>
                            <p className="font-bold text-sm text-[#0f1f1b]">{t.subject}</p>
                            <p className="text-[#52605b]">{t.userEmail} · {t.category} · {formatDate(t.createdAt)}</p>
                          </div>
                          <StatusText label={t.status} tone={t.status === 'resolved' ? 'good' : t.status === 'open' ? 'warn' : 'neutral'} />
                        </div>
                        <p className="text-[#35443f] bg-[#f7f9f8] p-3 rounded-lg">{t.message}</p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            placeholder="Write reply to customer..."
                            value={replyDrafts[t.id || ''] ?? t.adminReply ?? ''}
                            onChange={(e) => setReplyDrafts((p) => ({ ...p, [t.id || '']: e.target.value }))}
                            className={inputClass}
                          />
                          <button type="button" onClick={() => resolveTicket(t, 'resolved')} className={btnPrimary}>
                            Send &amp; Resolve
                          </button>
                          <button type="button" onClick={() => resolveTicket(t, 'closed')} className={btnSecondary}>
                            Close
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'refunds' && (
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Refund Review Queue ({refunds.length})</h3>
                {refunds.length === 0 ? (
                  <p className="text-xs text-[#52605b]">No refund requests submitted.</p>
                ) : (
                  <div className="divide-y divide-[#edf2ef] text-xs">
                    {refunds.map((r) => (
                      <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="font-mono font-bold text-[#0f1f1b]">{r.reference} · {formatMoney(r.amountNgn, 'NGN')}</p>
                          <p className="text-[#52605b]">{r.userEmail} · {r.reason}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusText label={r.status} tone={r.status === 'processed' ? 'good' : r.status === 'pending' ? 'warn' : 'bad'} />
                          {r.status === 'pending' && (
                            <>
                              <button type="button" onClick={() => updateRefund(r, 'approved')} className="px-3 py-1.5 bg-[#047857] text-white font-semibold rounded cursor-pointer">Approve</button>
                              <button type="button" onClick={() => updateRefund(r, 'rejected')} className="px-3 py-1.5 border border-[#cfd7d3] font-semibold rounded cursor-pointer">Reject</button>
                            </>
                          )}
                          {r.status === 'approved' && (
                            <button type="button" onClick={() => updateRefund(r, 'processed')} className="px-3 py-1.5 bg-[#0f1f1b] text-white font-semibold rounded cursor-pointer">Mark Processed</button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'health' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4 flex items-start gap-3">
                    {serverHealth?.ok ? <CheckCircle2 className="w-5 h-5 text-[#15803d] shrink-0" /> : <AlertTriangle className="w-5 h-5 text-[#b91c1c] shrink-0" />}
                    <div>
                      <p className="font-bold text-[#0f1f1b]">API Server Health</p>
                      <p className="text-[#52605b] mt-0.5">
                        {serverHealth?.ok ? `Online · Uptime ${serverHealth.uptimeSeconds}s` : 'Unreachable'}
                      </p>
                    </div>
                  </div>
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4 flex items-start gap-3">
                    {serverHealth?.paystackConfigured ? <CheckCircle2 className="w-5 h-5 text-[#15803d] shrink-0" /> : <AlertTriangle className="w-5 h-5 text-[#b45309] shrink-0" />}
                    <div>
                      <p className="font-bold text-[#0f1f1b]">Paystack Gateway</p>
                      <p className="text-[#52605b] mt-0.5">
                        {serverHealth?.paystackConfigured ? `Configured (${serverHealth.paystackMode})` : 'Launch Blocker: PAYSTACK_SECRET_KEY missing'}
                      </p>
                    </div>
                  </div>
                  <div className="bg-white border border-[#dfe5e2] rounded-xl p-4 flex items-start gap-3">
                    {metrics.consistencyIssues.length === 0 ? <CheckCircle2 className="w-5 h-5 text-[#15803d] shrink-0" /> : <AlertTriangle className="w-5 h-5 text-[#b45309] shrink-0" />}
                    <div>
                      <p className="font-bold text-[#0f1f1b]">Subscription Consistency Check</p>
                      <p className="text-[#52605b] mt-0.5">
                        {metrics.consistencyIssues.length === 0
                          ? 'All active plans within valid dates'
                          : `${metrics.consistencyIssues.length} expired record(s) flagged`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Landing Page Funnel Conversion Events */}
                <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Activity className="w-4 h-4 text-[#047857]" />
                    <h3 className="text-sm font-bold text-[#0f1f1b]">Server-Tracked Acquisition Funnel</h3>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
                    {Object.entries(serverHealth?.analyticsCounts || {}).length === 0 ? (
                      <p className="text-[#52605b] col-span-full">No conversion events logged since last server start.</p>
                    ) : (
                      Object.entries(serverHealth?.analyticsCounts || {}).map(([k, v]) => (
                        <div key={k} className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg p-3">
                          <p className="text-[#52605b] truncate">{k}</p>
                          <p className="font-mono text-base font-bold mt-0.5">{v}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* System & Webhook Error Log */}
                <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                  <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Recent System, Auth, Payment &amp; Webhook Events</h3>
                  {systemEvents.length === 0 && (serverHealth?.recentServerEvents?.length || 0) === 0 ? (
                    <p className="text-xs text-[#52605b]">Zero errors logged.</p>
                  ) : (
                    <div className="divide-y divide-[#edf2ef] text-xs">
                      {(serverHealth?.recentServerEvents || []).slice(0, 15).map((ev, i) => (
                        <div key={`srv-${i}`} className="py-2.5 flex justify-between gap-2">
                          <span><strong className="uppercase">{ev.category}</strong> · {ev.message}</span>
                          <span className="text-[#7c8a85] whitespace-nowrap">{formatDate(ev.timestamp)}</span>
                        </div>
                      ))}
                      {systemEvents.slice(0, 25).map((ev) => (
                        <div key={ev.id} className="py-2.5 flex justify-between gap-2">
                          <span>
                            <StatusText label={ev.severity} tone={ev.severity === 'error' || ev.severity === 'critical' ? 'bad' : ev.severity === 'warning' ? 'warn' : 'neutral'} />{' '}
                            <strong>{ev.category}:</strong> {ev.message}
                          </span>
                          <span className="text-[#7c8a85] whitespace-nowrap">{formatDate(ev.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'settings' && (
              <form onSubmit={saveConfig} className="bg-white border border-[#dfe5e2] rounded-xl p-6 max-w-xl space-y-4">
                <h3 className="text-base font-bold text-[#0f1f1b]">Support Info &amp; Founding Offer Controls</h3>
                <div>
                  <FieldLabel label="Support Email" required />
                  <input type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} className={inputClass} required />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Support Phone" />
                    <input type="text" value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} className={inputClass} />
                  </div>
                  <div>
                    <FieldLabel label="Support WhatsApp" />
                    <input type="text" value={supportWhatsApp} onChange={(e) => setSupportWhatsApp(e.target.value)} className={inputClass} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FieldLabel label="Founding Offer Cap" />
                    <input type="number" min="0" value={foundingLimit} onChange={(e) => setFoundingLimit(Number(e.target.value))} className={inputClass} />
                  </div>
                  <div>
                    <FieldLabel label="Verified Claimed Count" />
                    <input type="number" min="0" value={foundingClaimed} onChange={(e) => setFoundingClaimed(Number(e.target.value))} className={inputClass} />
                  </div>
                </div>
                <div className="pt-4 border-t border-[#dfe5e2] space-y-3">
                  <p className="text-xs font-bold text-[#0f1f1b]">Confidential Admin-Only Affiliate Config</p>
                  <p className="text-xs text-[#52605b]">Stored in <code className="font-mono">adminConfig/settings</code> — unreadable by ordinary customers.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div>
                      <FieldLabel label="Default Commission Rate (%)" />
                      <input type="number" min="0" max="50" value={defaultCommRate} onChange={(e) => setDefaultCommRate(Number(e.target.value))} className={inputClass} />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#111c18] pt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoTransfersFlag}
                        onChange={(e) => setAutoTransfersFlag(e.target.checked)}
                      />
                      Enable Paystack Auto-Transfer Flag
                    </label>
                  </div>
                </div>
                <button type="submit" className={btnPrimary}>Save Platform Settings</button>
              </form>
            )}

            {tab === 'logs' && (
              <div className="bg-white border border-[#dfe5e2] rounded-xl divide-y divide-[#edf2ef] text-xs">
                {logs.length === 0 ? (
                  <p className="p-6 text-[#52605b]">No administrative audit events recorded yet.</p>
                ) : (
                  logs.map((l) => (
                    <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-mono font-semibold text-[#0f1f1b]">{l.action}</p>
                        <p className="text-[#52605b]">{l.actorEmail} · {l.targetType}:{l.targetId} — {l.details}</p>
                      </div>
                      <span className="text-[#7c8a85] whitespace-nowrap">{formatDate(l.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
