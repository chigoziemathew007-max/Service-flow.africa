import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, HelpCircle, Loader2, ShieldAlert, Upload } from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db, sendEmailVerification } from '../../lib/firebase';
import { AFRICAN_MARKETS, PLANS, SERVICE_CATEGORIES } from '../../lib/plans';
import { compressImageFile, formatDate, formatMoney, friendlyFirestoreMessage, generateAffiliateCode } from '../../lib/format';
import { downloadSubscriptionReceiptPdf } from '../../lib/pdf';
import { exportCustomersCsv, exportInvoicesCsv, exportWorkspaceJson } from '../../lib/dataExport';
import { trackConversionEvent } from '../../lib/seo';
import { useApp } from '../../contexts/AppContext';
import type {
  Affiliate,
  BookingRequest,
  Business,
  BusinessMember,
  BusinessService,
  CountryCode,
  CurrencyCode,
  Customer,
  CustomerPayment,
  Invoice,
  Job,
  PlanId,
  PublicProfile,
  Quotation,
  Referral,
  RefundRequest,
  SubscriptionRecord,
  WithdrawalRequest,
} from '../../types/models';
import { btnDanger, btnPrimary, btnSecondary, FieldLabel, inputClass, StatusText } from '../UiPrimitives';

interface Props {
  mode: 'billing' | 'affiliate' | 'settings';
  business: Business;
  customers?: Customer[];
  quotations?: Quotation[];
  invoices?: Invoice[];
  jobs?: Job[];
  payments?: CustomerPayment[];
  members?: BusinessMember[];
  services?: BusinessService[];
  bookings?: BookingRequest[];
  onRefresh: () => Promise<void>;
}

export function BillingAffiliateSettingsModule({
  mode,
  business,
  customers = [],
  quotations = [],
  invoices = [],
  jobs = [],
  payments = [],
  members = [],
  services = [],
  bookings = [],
  onRefresh,
}: Props) {
  const {
    user,
    effectivePlanId,
    subscriptionExpired,
    inGracePeriod,
    cancelAtPeriodEnd,
    daysRemaining,
    notify,
    refreshWorkspace,
    navigate,
    logSystemEvent,
  } = useApp();

  // Config status from backend
  const [paystackStatus, setPaystackStatus] = useState<{ paystackConfigured: boolean; paystackMode: string } | null>(null);
  const [checkingOutPlan, setCheckingOutPlan] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState('');
  const [subsHistory, setSubsHistory] = useState<SubscriptionRecord[]>([]);
  const [refundRequests, setRefundRequests] = useState<RefundRequest[]>([]);
  const [refundRef, setRefundRef] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // Affiliate state
  const [affiliate, setAffiliate] = useState<Affiliate | null>(null);
  const [affiliateClicks, setAffiliateClicks] = useState<number>(0);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [affLoading, setAffLoading] = useState(false);
  const [bankName, setBankName] = useState('');
  const [acctNumber, setAcctNumber] = useState('');
  const [acctName, setAcctName] = useState('');
  const [withdrawAmt, setWithdrawAmt] = useState('');

  // Business settings state
  const [sName, setSName] = useState(business.name);
  const [sCategory, setSCategory] = useState(business.category);
  const [sCountry, setSCountry] = useState<CountryCode>(business.country);
  const [sCurrency, setSCurrency] = useState<CurrencyCode>(business.currency);
  const [sCity, setSCity] = useState(business.city || '');
  const [sAddress, setSAddress] = useState(business.address || '');
  const [sPhone, setSPhone] = useState(business.phone || '');
  const [sRc, setSRc] = useState(business.rcNumber || '');
  const [sHours, setSHours] = useState(business.workingHours || '');
  const [sBank, setSBank] = useState(business.bankName || '');
  const [sAcctName, setSAcctName] = useState(business.accountName || '');
  const [sAcctNum, setSAcctNum] = useState(business.accountNumber || '');
  const [sLogo, setSLogo] = useState(business.logoUrl || '');
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (mode === 'billing') {
      fetch('/api/config-status')
        .then((r) => r.json())
        .then((d) => setPaystackStatus(d))
        .catch(() => setPaystackStatus({ paystackConfigured: false, paystackMode: 'unconfigured' }));

      if (user) {
        getDocs(query(collection(db, 'subscriptions'), where('ownerId', '==', user.uid), limit(25)))
          .then((snap) =>
            setSubsHistory(
              snap.docs
                .map((d) => ({ id: d.id, ...(d.data() as SubscriptionRecord) }))
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            )
          )
          .catch(() => {});

        getDocs(query(collection(db, 'refundRequests'), where('ownerId', '==', user.uid), limit(20)))
          .then((snap) =>
            setRefundRequests(
              snap.docs
                .map((d) => ({ id: d.id, ...(d.data() as RefundRequest) }))
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            )
          )
          .catch(() => {});
      }

      // Check URL callback verification
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref');
      if (params.get('billing') === 'verify' && ref) {
        fetch('/api/paystack/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reference: ref }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.verified) {
              setVerifyMessage(`Payment reference ${ref} verified with Paystack (₦${Number(d.amountNgn || 0).toLocaleString()}).`);
            } else {
              setVerifyMessage(d.error || 'Payment verification pending or unsuccessful.');
              logSystemEvent('payment', 'warning', `Verification unsuccessful for ${ref}`, d.error || 'unknown');
            }
          })
          .catch(() => {
            setVerifyMessage('Could not verify reference right now.');
            logSystemEvent('payment', 'error', `Network failure verifying ${ref}`);
          });
      }
    }

    if (mode === 'affiliate' && user) {
      setAffLoading(true);
      Promise.all([
        getDoc(doc(db, 'affiliates', user.uid)),
        getDocs(query(collection(db, 'referrals'), where('affiliateUid', '==', user.uid), limit(50))),
        getDocs(query(collection(db, 'withdrawals'), where('affiliateUid', '==', user.uid), limit(50))),
      ])
        .then(([affSnap, refSnap, wSnap]) => {
          if (affSnap.exists()) {
            const data = affSnap.data() as Affiliate;
            setAffiliate(data);
            setBankName(data.bankName || '');
            setAcctNumber(data.accountNumber || '');
            setAcctName(data.accountName || '');
            getDocs(query(collection(db, 'affiliateClicks'), where('affiliateCode', '==', data.code), limit(300)))
              .then((cSnap) => setAffiliateClicks(cSnap.size))
              .catch(() => setAffiliateClicks(0));
          }
          setReferrals(refSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Referral) })));
          setWithdrawals(
            wSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as WithdrawalRequest) }))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          );
        })
        .catch(() => {})
        .finally(() => setAffLoading(false));
    }
  }, [mode, user, logSystemEvent]);

  const startPaystackCheckout = async (planId: Exclude<PlanId, 'free'>) => {
    if (!user || !business.id) return;
    setCheckingOutPlan(planId);
    setVerifyMessage('');
    trackConversionEvent('checkout_start', '/dashboard?tab=billing', planId);
    try {
      const res = await fetch('/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          planId,
          businessId: business.id,
          ownerId: user.uid,
          referredByCode: business.referredByCode || '',
          ownAffiliateCode: affiliate?.code || '',
          callbackUrl: `${window.location.origin}/dashboard?tab=billing&billing=verify`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyMessage(data.error || 'Paystack checkout is not configured yet.');
        notify(data.error || 'Configure PAYSTACK_SECRET_KEY to enable live payments.', 'error');
        logSystemEvent('payment', 'warning', `Paystack init blocked for ${planId}`, data.code || data.error);
        return;
      }

      const refCode = business.referredByCode && business.referredByCode !== affiliate?.code ? business.referredByCode : '';
      const now = new Date().toISOString();
      const subDoc: SubscriptionRecord = {
        businessId: business.id,
        ownerId: user.uid,
        planId,
        amountNgn: data.amountNgn,
        amountKobo: data.amountKobo,
        currency: 'NGN',
        reference: data.reference,
        status: 'pending',
        verifiedByServer: false,
        gateway: 'paystack',
        periodDays: data.periodDays,
        ...(refCode ? { referredByCode: refCode, isDirectCustomer: false } : { isDirectCustomer: true }),
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'subscriptions', data.reference), subDoc);
      window.location.assign(data.authorizationUrl);
    } catch (err) {
      logSystemEvent('payment', 'error', 'Checkout initialization exception', String(err));
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setCheckingOutPlan(null);
    }
  };

  const handleToggleCancelRenewal = async () => {
    if (!business.id) return;
    setCancelling(true);
    try {
      const nextCancel = !cancelAtPeriodEnd;
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'businesses', business.id), {
        cancelAtPeriodEnd: nextCancel,
        ...(nextCancel ? { cancelledAt: now } : {}),
        updatedAt: now,
      });
      logSystemEvent('subscription', 'info', nextCancel ? 'User scheduled cancellation at period end' : 'User resumed renewal', business.id);
      await refreshWorkspace();
      notify(
        nextCancel
          ? 'Subscription set to cancel at period end. Your access continues until expiry.'
          : 'Cancellation reversed. Your renewal reminder is active again.',
        'success'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitRefundRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !business.id) return;
    const matchedSub = subsHistory.find((s) => s.reference === refundRef.trim());
    if (!refundRef.trim() || !refundReason.trim()) {
      notify('Enter the transaction reference and reason.', 'error');
      return;
    }
    setSubmittingRefund(true);
    try {
      const now = new Date().toISOString();
      const id = `rfd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const reqDoc: RefundRequest = {
        ownerId: user.uid,
        businessId: business.id,
        userEmail: user.email || '',
        reference: refundRef.trim(),
        amountNgn: matchedSub?.amountNgn || 0,
        reason: refundReason.trim(),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'refundRequests', id), reqDoc);
      setRefundRequests((prev) => [{ id, ...reqDoc }, ...prev]);
      setRefundRef('');
      setRefundReason('');
      notify('Refund request submitted for verified review.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const handleApplyAffiliate = async () => {
    if (!user) return;
    try {
      const now = new Date().toISOString();
      const code = generateAffiliateCode(business.name || user.displayName || 'SFA');
      const aff: Affiliate = {
        uid: user.uid,
        name: user.displayName || business.name,
        email: user.email || '',
        code,
        status: 'pending',
        commissionRate: 15,
        totalReferred: 0,
        totalEarnedNgn: 0,
        totalPaidNgn: 0,
        pendingWithdrawalNgn: 0,
        bankName: bankName.trim(),
        accountNumber: acctNumber.trim(),
        accountName: acctName.trim(),
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'affiliates', user.uid), aff);
      setAffiliate(aff);
      notify('Affiliate application submitted.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleSaveAffiliateBank = async () => {
    if (!user || !affiliate) return;
    try {
      await updateDoc(doc(db, 'affiliates', user.uid), {
        bankName: bankName.trim(),
        accountNumber: acctNumber.trim(),
        accountName: acctName.trim(),
        updatedAt: new Date().toISOString(),
      });
      notify('Payout bank details saved.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !affiliate || affiliate.status !== 'approved') return;
    const amt = Number(withdrawAmt);
    const available = affiliate.totalEarnedNgn - affiliate.totalPaidNgn - affiliate.pendingWithdrawalNgn;
    if (!Number.isFinite(amt) || amt < 1000 || amt > available) {
      notify(`Enter an amount between ₦1,000 and ${formatMoney(Math.max(0, available), 'NGN')}.`, 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      const id = `wd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const req: WithdrawalRequest = {
        affiliateUid: user.uid,
        affiliateEmail: affiliate.email,
        amountNgn: amt,
        bankName: bankName.trim(),
        accountNumber: acctNumber.trim(),
        accountName: acctName.trim(),
        status: 'pending',
        notes: '',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'withdrawals', id), req);
      setWithdrawals((p) => [{ id, ...req }, ...p]);
      setWithdrawAmt('');
      notify('Withdrawal request submitted for admin approval.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 320, 0.78);
      if (compressed.length > 140_000) {
        notify('Logo image is too large. Please pick a simpler image.', 'error');
        return;
      }
      setSLogo(compressed);
      notify('Logo compressed and ready to save.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.id) return;
    setSavingSettings(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'businesses', business.id), {
        name: sName.trim(),
        category: sCategory,
        country: sCountry,
        currency: sCurrency,
        city: sCity.trim(),
        address: sAddress.trim(),
        phone: sPhone.trim(),
        rcNumber: sRc.trim(),
        workingHours: sHours.trim(),
        logoUrl: sLogo,
        bankName: sBank.trim(),
        accountName: sAcctName.trim(),
        accountNumber: sAcctNum.trim(),
        paymentInstructions: sBank.trim()
          ? `Bank: ${sBank.trim()} | Account: ${sAcctName.trim()} (${sAcctNum.trim()})`
          : '',
        updatedAt: now,
      });

      const pubSnap = await getDoc(doc(db, 'publicProfiles', business.slug));
      if (pubSnap.exists()) {
        const existingPub = pubSnap.data() as PublicProfile;
        await setDoc(doc(db, 'publicProfiles', business.slug), {
          ...existingPub,
          name: sName.trim(),
          category: sCategory,
          country: sCountry,
          currency: sCurrency,
          city: sCity.trim(),
          phone: sPhone.trim(),
          workingHours: sHours.trim(),
          logoUrl: sLogo,
          updatedAt: now,
        });
      }

      await refreshWorkspace();
      await onRefresh();
      notify('Business settings updated.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  if (mode === 'billing') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0f1f1b]">Subscription &amp; Billing</h2>
            <p className="text-xs text-[#52605b] mt-0.5">
              Active access: <strong className="text-[#0f1f1b] capitalize">{effectivePlanId}</strong>
              {inGracePeriod ? ' · In 3-day grace period' : ''}
              {cancelAtPeriodEnd ? ' · Cancels at period end' : ''}
              {daysRemaining !== null && !subscriptionExpired ? ` · ${daysRemaining} days left` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/help')}
            className={`${btnSecondary} text-xs py-2 px-3`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Billing Help
          </button>
        </div>

        {subscriptionExpired && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
            Your previous subscription period has expired or is suspended. Workspace access has reverted automatically to Free limits until a verified renewal payment succeeds.
          </div>
        )}

        {inGracePeriod && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
            Your last renewal is past due. You are inside a 3-day grace window to complete renewal before reverting automatically to Free limits.
          </div>
        )}

        {paystackStatus && !paystackStatus.paystackConfigured && (
          <div className="bg-[#f7f9f8] border border-[#cfd7d3] rounded-xl p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
            <div className="text-xs text-[#35443f] leading-relaxed">
              <p className="font-bold text-[#0f1f1b]">Paystack Live/Test Credentials Required</p>
              <p className="mt-1">
                Live checkout requires <code className="font-mono bg-white px-1 rounded">PAYSTACK_SECRET_KEY</code> and{' '}
                <code className="font-mono bg-white px-1 rounded">PAYSTACK_PUBLIC_KEY</code> configured on the server. No fake or simulated payments are allowed.
              </p>
            </div>
          </div>
        )}

        {verifyMessage && (
          <div className="bg-white border border-[#dfe5e2] rounded-xl p-4 text-xs text-[#111c18]">
            {verifyMessage}
          </div>
        )}

        {/* Founding Offer Card */}
        <div className="bg-[#0f1f1b] text-white rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-emerald-300">Founding Business Offer · First 100 Businesses</p>
            <h3 className="text-xl font-display font-bold mt-1">
              {formatMoney(PLANS.founding.priceNgn, 'NGN')} one-time · 90 days of Professional
            </h3>
            <p className="text-xs text-white/75 mt-2 leading-relaxed">{PLANS.founding.renewalNote}</p>
          </div>
          <button
            type="button"
            disabled={Boolean(checkingOutPlan)}
            onClick={() => startPaystackCheckout('founding')}
            className="px-5 py-3 text-sm font-semibold text-[#0f1f1b] bg-white hover:bg-[#edf2ef] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {checkingOutPlan === 'founding' ? 'Initializing...' : 'Pay ₦25,000 via Paystack'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['starter', 'professional', 'business'] as const).map((id) => {
            const p = PLANS[id];
            const isCurrent = effectivePlanId === id;
            return (
              <div key={id} className="bg-white border border-[#dfe5e2] rounded-xl p-5 flex flex-col">
                <h4 className="text-base font-bold text-[#0f1f1b]">{p.name}</h4>
                <p className="font-mono text-xl font-bold text-[#047857] mt-1 tabular-nums">
                  {formatMoney(p.priceNgn, 'NGN')} <span className="font-sans text-xs font-normal text-[#52605b]">{p.billingLabel}</span>
                </p>
                <ul className="mt-4 space-y-2 text-xs text-[#35443f] flex-1 mb-5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#047857] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={isCurrent || Boolean(checkingOutPlan)}
                  onClick={() => startPaystackCheckout(id)}
                  className={isCurrent ? `${btnSecondary} w-full` : `${btnPrimary} w-full`}
                >
                  {checkingOutPlan === id ? 'Connecting...' : isCurrent ? 'Current Plan' : 'Pay via Paystack'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Self-Service Subscription Management & Refund Request */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#dfe5e2] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0f1f1b]">Cancel or Resume Subscription</h3>
            <p className="text-xs text-[#52605b] leading-relaxed">
              Manage renewals independently without contacting support. Cancelling stops future renewals while preserving your paid access until the end of your current period. Your business records are never deleted.
            </p>
            {effectivePlanId === 'free' ? (
              <p className="text-xs text-[#7c8a85]">You are currently on the Free plan — no active paid subscription to cancel.</p>
            ) : (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleToggleCancelRenewal}
                className={cancelAtPeriodEnd ? btnPrimary : btnDanger}
              >
                {cancelling ? 'Updating...' : cancelAtPeriodEnd ? 'Resume Renewal Status' : 'Cancel at Period End'}
              </button>
            )}
          </div>

          <form onSubmit={handleSubmitRefundRequest} className="bg-white border border-[#dfe5e2] rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0f1f1b]">Request Refund Review</h3>
            <p className="text-xs text-[#52605b]">
              Refunds are never auto-issued blindly; submit your Paystack transaction reference for verified review.
            </p>
            <input
              type="text"
              placeholder="Transaction reference (e.g. SFA-PRO-...)"
              value={refundRef}
              onChange={(e) => setRefundRef(e.target.value)}
              className={inputClass}
              maxLength={120}
              required
            />
            <input
              type="text"
              placeholder="Short reason for refund request"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              className={inputClass}
              maxLength={500}
              required
            />
            <button type="submit" disabled={submittingRefund} className={btnSecondary}>
              {submittingRefund && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Submit Refund Request
            </button>
            {refundRequests.length > 0 && (
              <div className="pt-2 border-t border-[#edf2ef] space-y-1.5 text-xs">
                {refundRequests.slice(0, 3).map((r) => (
                  <div key={r.id} className="flex justify-between">
                    <span className="font-mono truncate max-w-[180px]">{r.reference}</span>
                    <StatusText label={r.status} tone={r.status === 'processed' ? 'good' : r.status === 'pending' ? 'warn' : 'bad'} />
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>

        {/* Subscription Payment History with Downloadable Receipts */}
        <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Platform Subscription History &amp; Receipts</h3>
          {subsHistory.length === 0 ? (
            <p className="text-xs text-[#52605b]">No subscription transactions initiated yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#dfe5e2] text-[#52605b]">
                    <th className="py-2 pr-3">Reference</th>
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3 text-right">Date</th>
                    <th className="py-2 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ef]">
                  {subsHistory.map((s) => (
                    <tr key={s.id || s.reference}>
                      <td className="py-2.5 pr-3 font-mono">{s.reference}</td>
                      <td className="py-2.5 pr-3 capitalize">{s.planId}</td>
                      <td className="py-2.5 pr-3 text-right font-mono">{formatMoney(s.amountNgn, 'NGN')}</td>
                      <td className="py-2.5 pr-3">
                        <StatusText
                          label={s.verifiedByServer ? 'Verified Paid' : s.status}
                          tone={s.verifiedByServer && s.status === 'success' ? 'good' : s.status === 'pending' ? 'warn' : 'bad'}
                        />
                      </td>
                      <td className="py-2.5 pr-3 text-right text-[#52605b]">{formatDate(s.createdAt)}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            downloadSubscriptionReceiptPdf(s, business.name, user?.email || '');
                            notify('Subscription receipt downloaded.', 'success');
                          }}
                          className="p-1.5 text-[#52605b] hover:text-[#0f1f1b] hover:bg-[#edf2ef] rounded cursor-pointer"
                          title="Download receipt PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'affiliate') {
    const refLink = affiliate ? `${window.location.origin}/auth?mode=register&ref=${affiliate.code}` : '';
    const availableBalance = affiliate
      ? Math.max(0, affiliate.totalEarnedNgn - affiliate.totalPaidNgn - affiliate.pendingWithdrawalNgn)
      : 0;

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0f1f1b]">Affiliate Programme</h2>
          <p className="text-xs text-[#52605b] mt-0.5">
            Earn 15% commission on eligible verified subscription revenue for the first 12 months of every referred paying business.
          </p>
        </div>

        {affLoading ? (
          <div className="py-12 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#047857]" /></div>
        ) : !affiliate ? (
          <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 max-w-2xl space-y-4">
            <h3 className="text-lg font-bold text-[#0f1f1b]">Apply for an affiliate partner link</h3>
            <p className="text-sm text-[#52605b] leading-relaxed">
              Share ServiceFlow Africa with solar installers, cleaning teams, electricians, AC technicians, and event planners. Commission applies only to verified, non-refunded subscription payments and withdrawals require administrator approval.
            </p>
            <button type="button" onClick={handleApplyAffiliate} className={btnPrimary}>
              Submit Affiliate Application
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="bg-[#0f1f1b] text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-emerald-300 font-semibold">
                  Partner Status: <span className="capitalize">{affiliate.status}</span> · Code: {affiliate.code}
                </p>
                <p className="font-mono text-sm truncate mt-1">{refLink}</p>
              </div>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(refLink).then(() => notify('Referral link copied.', 'success'))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white text-[#0f1f1b] rounded-lg shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Referral Link
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                <p className="text-xs text-[#52605b]">Link Clicks</p>
                <p className="font-mono text-xl font-bold mt-1">{affiliateClicks}</p>
              </div>
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                <p className="text-xs text-[#52605b]">Registrations</p>
                <p className="font-mono text-xl font-bold mt-1">{Math.max(affiliate.totalReferred, referrals.length)}</p>
              </div>
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                <p className="text-xs text-[#52605b]">Paid Conversions</p>
                <p className="font-mono text-xl font-bold text-[#047857] mt-1">
                  {referrals.filter((r) => r.status === 'converted' || r.status === 'paid').length}
                </p>
              </div>
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                <p className="text-xs text-[#52605b]">Total Earned</p>
                <p className="font-mono text-xl font-bold text-[#15803d] mt-1">{formatMoney(affiliate.totalEarnedNgn, 'NGN')}</p>
              </div>
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                <p className="text-xs text-[#52605b]">Paid Out</p>
                <p className="font-mono text-xl font-bold mt-1">{formatMoney(affiliate.totalPaidNgn, 'NGN')}</p>
              </div>
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
                <p className="text-xs text-[#52605b]">Available</p>
                <p className="font-mono text-xl font-bold text-[#047857] mt-1">{formatMoney(availableBalance, 'NGN')}</p>
              </div>
            </div>

            {/* Ready-to-share promotional kit */}
            <div className="bg-white border border-[#dfe5e2] rounded-xl p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[#0f1f1b]">Promotional Copy Kit</h3>
                <p className="text-xs text-[#52605b] mt-0.5">
                  Copy and paste into WhatsApp statuses, emails, or social posts manually (no automated third-party group posting).
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {[
                  {
                    label: 'WhatsApp Message',
                    text: `Stop losing service jobs and unpaid invoices in chats. ServiceFlow Africa lets you send PDF quotes, invoices with your own bank details, track jobs, and take bookings online. Start free here: ${refLink}`,
                  },
                  {
                    label: 'Social Post Caption',
                    text: `Running a solar, cleaning, AC, electrical, or plumbing crew? Organize customers, quotes, invoices, and team schedules in one mobile-first workspace. Try ServiceFlow Africa free: ${refLink}`,
                  },
                ].map((promo) => (
                  <div key={promo.label} className="p-3 bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0f1f1b]">{promo.label}</span>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(promo.text).then(() => notify(`${promo.label} copied.`, 'success'))}
                        className="text-[#047857] font-semibold hover:underline cursor-pointer"
                      >
                        Copy
                      </button>
                    </div>
                    <p className="text-[#35443f] leading-relaxed">{promo.text}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0f1f1b]">Payout Bank Details</h3>
                <input type="text" placeholder="Bank name" value={bankName} onChange={(e) => setBankName(e.target.value)} className={inputClass} />
                <input type="text" placeholder="Account number" value={acctNumber} onChange={(e) => setAcctNumber(e.target.value)} className={inputClass} />
                <input type="text" placeholder="Account name" value={acctName} onChange={(e) => setAcctName(e.target.value)} className={inputClass} />
                <button type="button" onClick={handleSaveAffiliateBank} className={btnSecondary}>Save Bank Details</button>
              </div>

              <form onSubmit={handleRequestWithdrawal} className="bg-white border border-[#dfe5e2] rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0f1f1b]">Request Commission Withdrawal</h3>
                <p className="text-xs text-[#52605b]">
                  Minimum ₦1,000. Only approved affiliates with eligible verified earnings may submit withdrawal requests.
                </p>
                <input
                  type="number"
                  min="1000"
                  placeholder="Amount (NGN)"
                  value={withdrawAmt}
                  onChange={(e) => setWithdrawAmt(e.target.value)}
                  className={inputClass}
                  disabled={affiliate.status !== 'approved'}
                />
                <button type="submit" disabled={affiliate.status !== 'approved'} className={btnPrimary}>
                  Submit Withdrawal Request
                </button>
              </form>
            </div>

            {/* Full Referral & Withdrawal History Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Referrals ({referrals.length})</h3>
                {referrals.length === 0 ? (
                  <p className="text-xs text-[#52605b]">No referrals recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#edf2ef] text-xs tabular-nums">
                    {referrals.map((r) => (
                      <div key={r.id} className="py-2.5 flex justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#111c18]">{r.referredBusinessName}</p>
                          <p className="text-[#52605b]">{r.planId} · {formatDate(r.createdAt)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-semibold text-[#15803d]">{formatMoney(r.commissionAmountNgn, 'NGN')}</p>
                          <StatusText label={r.status} tone={r.status === 'paid' || r.status === 'converted' ? 'good' : 'neutral'} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
                <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Withdrawals ({withdrawals.length})</h3>
                {withdrawals.length === 0 ? (
                  <p className="text-xs text-[#52605b]">No withdrawal requests submitted yet.</p>
                ) : (
                  <div className="divide-y divide-[#edf2ef] text-xs tabular-nums">
                    {withdrawals.map((w) => (
                      <div key={w.id} className="py-2.5 flex justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#111c18]">{formatMoney(w.amountNgn, 'NGN')}</p>
                          <p className="text-[#52605b]">{w.bankName} · {formatDate(w.createdAt)}</p>
                        </div>
                        <StatusText label={w.status} tone={w.status === 'paid' ? 'good' : w.status === 'pending' ? 'warn' : 'bad'} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Business Settings + Self-Service Data Export
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[#0f1f1b]">Workspace Settings</h2>
        <p className="text-xs text-[#52605b] mt-0.5">Manage business identity, regional currency, bank instructions, and data backups.</p>
      </div>

      {user && !user.emailVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <span>Your email address is not verified yet. Verify it to protect account recovery and security.</span>
          <button
            type="button"
            onClick={() =>
              auth.currentUser &&
              sendEmailVerification(auth.currentUser)
                .then(() => notify('Verification email sent.', 'success'))
                .catch(() => notify('Could not send verification email right now.', 'error'))
            }
            className="font-semibold underline whitespace-nowrap cursor-pointer"
          >
            Resend Verification Email
          </button>
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="bg-white border border-[#dfe5e2] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-4 pb-4 border-b border-[#dfe5e2]">
          {sLogo ? (
            <img src={sLogo} alt="Business logo" referrerPolicy="no-referrer" className="w-14 h-14 rounded-lg object-cover border border-[#dfe5e2]" />
          ) : (
            <div className="w-14 h-14 rounded-lg bg-[#edf2ef] flex items-center justify-center text-xs font-bold text-[#52605b]">LOGO</div>
          )}
          <div>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#f7f9f8] border border-[#cfd7d3] rounded-lg cursor-pointer hover:bg-[#edf2ef]">
              <Upload className="w-3.5 h-3.5" />
              Upload Business Logo
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </label>
            <p className="text-xs text-[#7c8a85] mt-1">Automatically compressed for fast mobile loading.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel label="Business Name" required />
            <input type="text" value={sName} onChange={(e) => setSName(e.target.value)} className={inputClass} required maxLength={120} />
          </div>
          <div>
            <FieldLabel label="Category" required />
            <select value={sCategory} onChange={(e) => setSCategory(e.target.value)} className={inputClass}>
              {SERVICE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <FieldLabel label="Country" />
            <select
              value={sCountry}
              onChange={(e) => {
                const c = e.target.value as CountryCode;
                setSCountry(c);
                const m = AFRICAN_MARKETS.find((x) => x.country === c);
                if (m) setSCurrency(m.currency);
              }}
              className={inputClass}
            >
              {AFRICAN_MARKETS.map((m) => <option key={m.country} value={m.country}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <FieldLabel label="Currency" />
            <input type="text" value={sCurrency} readOnly className={`${inputClass} bg-[#f7f9f8] font-mono`} />
          </div>
          <div>
            <FieldLabel label="RC / Reg No." />
            <input type="text" value={sRc} onChange={(e) => setSRc(e.target.value)} className={inputClass} maxLength={60} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel label="City" />
            <input type="text" value={sCity} onChange={(e) => setSCity(e.target.value)} className={inputClass} maxLength={80} />
          </div>
          <div>
            <FieldLabel label="Phone / WhatsApp" />
            <input type="tel" value={sPhone} onChange={(e) => setSPhone(e.target.value)} className={inputClass} maxLength={40} />
          </div>
        </div>

        <div>
          <FieldLabel label="Street Address" />
          <input type="text" value={sAddress} onChange={(e) => setSAddress(e.target.value)} className={inputClass} maxLength={240} />
        </div>

        <div>
          <FieldLabel label="Working Hours" />
          <input type="text" value={sHours} onChange={(e) => setSHours(e.target.value)} className={inputClass} maxLength={160} />
        </div>

        <div className="pt-3 border-t border-[#dfe5e2]">
          <p className="text-xs font-bold text-[#0f1f1b] mb-3">Direct Bank Instructions (Displayed on Your Customer Invoices)</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="text" placeholder="Bank name" value={sBank} onChange={(e) => setSBank(e.target.value)} className={inputClass} />
            <input type="text" placeholder="Account number" value={sAcctNum} onChange={(e) => setSAcctNum(e.target.value)} className={inputClass} />
            <input type="text" placeholder="Account name" value={sAcctName} onChange={(e) => setSAcctName(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div className="flex justify-end pt-3">
          <button type="submit" disabled={savingSettings} className={btnPrimary}>
            {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Workspace Settings
          </button>
        </div>
      </form>

      {/* Self-Service Data Export & Ownership */}
      <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#0f1f1b]">Data Export &amp; Ownership</h3>
          <p className="text-xs text-[#52605b] mt-0.5">
            Download a portable copy of your business records anytime — no support ticket required.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              exportWorkspaceJson({ business, customers, quotations, invoices, jobs, payments, members, services, bookings });
              notify('Full workspace backup (JSON) downloaded.', 'success');
            }}
            className={btnSecondary}
          >
            <Download className="w-4 h-4" />
            Full Backup (JSON)
          </button>
          <button
            type="button"
            onClick={() => {
              exportCustomersCsv(business, customers);
              notify('Customers CSV exported.', 'success');
            }}
            className={btnSecondary}
          >
            <Download className="w-4 h-4" />
            Customers (CSV)
          </button>
          <button
            type="button"
            onClick={() => {
              exportInvoicesCsv(business, invoices);
              notify('Invoices CSV exported.', 'success');
            }}
            className={btnSecondary}
          >
            <Download className="w-4 h-4" />
            Invoices (CSV)
          </button>
        </div>
      </div>
    </div>
  );
}
