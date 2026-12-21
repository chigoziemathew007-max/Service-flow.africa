import React, { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { AFRICAN_MARKETS, SERVICE_CATEGORIES } from '../lib/plans';
import { friendlyFirestoreMessage, makeSlug } from '../lib/format';
import { useApp } from '../contexts/AppContext';
import type { Business, CountryCode, CurrencyCode, PublicProfile } from '../types/models';
import { btnPrimary, btnSecondary, FieldLabel, inputClass } from '../components/UiPrimitives';

export function OnboardingPage() {
  const { user, business, navigate, notify, refreshWorkspace, referralCode } = useApp();

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(business?.name || '');
  const [category, setCategory] = useState(business?.category || SERVICE_CATEGORIES[0]);
  const [country, setCountry] = useState<CountryCode>(business?.country || 'NG');
  const [currency, setCurrency] = useState<CurrencyCode>(business?.currency || 'NGN');
  const [city, setCity] = useState(business?.city || '');
  const [address, setAddress] = useState(business?.address || '');
  const [phone, setPhone] = useState(business?.phone || '');
  const [rcNumber, setRcNumber] = useState(business?.rcNumber || '');
  const [workingHours, setWorkingHours] = useState(business?.workingHours || 'Mon–Sat, 8:00 AM – 6:00 PM');
  const [bankName, setBankName] = useState(business?.bankName || '');
  const [accountName, setAccountName] = useState(business?.accountName || '');
  const [accountNumber, setAccountNumber] = useState(business?.accountNumber || '');
  const [saving, setSaving] = useState(false);

  const handleCountryChange = (code: CountryCode) => {
    setCountry(code);
    const market = AFRICAN_MARKETS.find((m) => m.country === code);
    if (market) setCurrency(market.currency);
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!name.trim()) {
      notify('Please enter your business name.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const bizId = business?.id || `biz-${user.uid.slice(0, 12)}-${Date.now().toString(36)}`;
      const slug = `${makeSlug(name)}-${bizId.slice(-5)}`;

      const bizData: Business = {
        ownerId: user.uid,
        name: name.trim(),
        slug,
        category,
        country,
        currency,
        city: city.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: user.email || '',
        rcNumber: rcNumber.trim(),
        workingHours: workingHours.trim(),
        bankName: bankName.trim(),
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
        paymentInstructions: bankName.trim()
          ? `Please transfer directly to ${bankName.trim()} (${accountName.trim()} - ${accountNumber.trim()}) and share proof of payment.`
          : '',
        planId: 'free',
        subscriptionStatus: 'free',
        foundingOfferClaimed: false,
        bookingEnabled: true,
        onboardingCompleted: true,
        suspended: false,
        quoteSeq: 0,
        invoiceSeq: 0,
        ...(referralCode ? { referredByCode: referralCode } : {}),
        createdAt: now,
        updatedAt: now,
      };

      await setDoc(doc(db, 'businesses', bizId), bizData);

      // Register owner member doc keyed by UID for RBAC rules
      await setDoc(doc(db, 'businesses', bizId, 'members', user.uid), {
        businessId: bizId,
        ownerId: user.uid,
        name: user.displayName || name.trim(),
        email: user.email || '',
        phone: phone.trim(),
        role: 'Owner',
        status: 'active',
        memberUid: user.uid,
        createdAt: now,
        updatedAt: now,
      });

      // Publish safe non-PII public profile for shareable booking link
      const publicProfile: PublicProfile = {
        businessId: bizId,
        ownerId: user.uid,
        slug,
        name: bizData.name,
        category: bizData.category,
        country: bizData.country,
        currency: bizData.currency,
        city: bizData.city || '',
        phone: bizData.phone || '',
        workingHours: bizData.workingHours || '',
        bookingEnabled: true,
        services: [],
        updatedAt: now,
      };
      await setDoc(doc(db, 'publicProfiles', slug), publicProfile);

      // Save activeBusinessId on user profile
      await updateDoc(doc(db, 'users', user.uid), {
        activeBusinessId: bizId,
        updatedAt: now,
      }).catch(() => {});

      await refreshWorkspace();
      notify('Your business workspace is ready!', 'success');
      navigate('/dashboard');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, 'businesses');
      } catch (wrapped) {
        notify(friendlyFirestoreMessage(wrapped), 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f9f8] flex flex-col">
      <header className="h-16 bg-white border-b border-[#dfe5e2] px-4 sm:px-8 flex items-center justify-between">
        <span className="font-display font-extrabold text-base text-[#0f1f1b]">ServiceFlow Africa</span>
        <span className="text-xs text-[#52605b]">Workspace Setup · Step {step} of 2</span>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <form onSubmit={handleFinish} className="w-full max-w-xl bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold text-[#0f1f1b]">
              {step === 1 ? 'Tell us about your business' : 'Contact & direct payment details'}
            </h1>
            <p className="text-sm text-[#52605b] mt-1">
              {step === 1
                ? 'This information appears on your quotations, invoices, and public booking page.'
                : 'Add your own bank account details so customers pay directly to your business.'}
            </p>
          </div>

          {step === 1 ? (
            <div className="space-y-4">
              <div>
                <FieldLabel htmlFor="biz-name" label="Business name" required />
                <input
                  id="biz-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. SunBright Solar Services Ltd"
                  className={inputClass}
                  required
                  maxLength={120}
                />
              </div>

              <div>
                <FieldLabel htmlFor="biz-cat" label="Business category" required />
                <select
                  id="biz-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputClass}
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="biz-country" label="Country" required />
                  <select
                    id="biz-country"
                    value={country}
                    onChange={(e) => handleCountryChange(e.target.value as CountryCode)}
                    className={inputClass}
                  >
                    {AFRICAN_MARKETS.map((m) => (
                      <option key={m.country} value={m.country}>
                        {m.name} ({m.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <FieldLabel htmlFor="biz-city" label="City / State" />
                  <input
                    id="biz-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Lagos"
                    className={inputClass}
                    maxLength={80}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="biz-rc" label="Business registration / RC number (optional)" />
                <input
                  id="biz-rc"
                  type="text"
                  value={rcNumber}
                  onChange={(e) => setRcNumber(e.target.value)}
                  placeholder="RC 1234567"
                  className={inputClass}
                  maxLength={60}
                />
              </div>

              <div className="pt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!name.trim()) {
                      notify('Enter your business name first.', 'error');
                      return;
                    }
                    setStep(2);
                  }}
                  className={btnPrimary}
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="biz-phone" label="Business phone / WhatsApp" required />
                  <input
                    id="biz-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0803 000 0000"
                    className={inputClass}
                    required
                    maxLength={40}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="biz-hours" label="Working hours" />
                  <input
                    id="biz-hours"
                    type="text"
                    value={workingHours}
                    onChange={(e) => setWorkingHours(e.target.value)}
                    className={inputClass}
                    maxLength={160}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="biz-address" label="Business address" />
                <input
                  id="biz-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street address"
                  className={inputClass}
                  maxLength={240}
                />
              </div>

              <div className="pt-3 border-t border-[#dfe5e2]">
                <p className="text-xs font-semibold text-[#0f1f1b] mb-3">
                  Bank Details for Customer Invoices (Optional — editable anytime)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank name"
                    className={inputClass}
                    maxLength={80}
                  />
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Account number"
                    className={inputClass}
                    maxLength={40}
                  />
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Account name"
                    className={inputClass}
                    maxLength={120}
                  />
                </div>
              </div>

              <div className="pt-4 flex items-center justify-between gap-3">
                <button type="button" onClick={() => setStep(1)} className={btnSecondary}>
                  Back
                </button>
                <button type="submit" disabled={saving} className={btnPrimary}>
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Launch Workspace
                </button>
              </div>
            </div>
          )}
        </form>
      </main>
    </div>
  );
}
