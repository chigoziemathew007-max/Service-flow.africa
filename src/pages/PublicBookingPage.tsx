import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, MapPin, Phone, Loader2, ArrowLeft } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { buildWhatsAppUrl, formatMoney, friendlyFirestoreMessage } from '../lib/format';
import type { BookingRequest, PublicProfile } from '../types/models';
import { btnPrimary, FieldLabel, inputClass } from '../components/UiPrimitives';
import { useApp } from '../contexts/AppContext';

export function PublicBookingPage({ slug }: { slug: string }) {
  const { navigate } = useApp();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError('');
    getDoc(doc(db, 'publicProfiles', slug))
      .then((snap) => {
        if (!snap.exists()) {
          setError('This business booking page could not be found.');
          setProfile(null);
        } else {
          const data = snap.data() as PublicProfile;
          setProfile(data);
          if (data.services?.length > 0) {
            setServiceName(data.services[0].name);
          }
        }
      })
      .catch(() => setError('Could not load business profile right now.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!profile.bookingEnabled) {
      setError('Online booking requests are currently paused for this business.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const now = new Date().toISOString();
      const bookingId = `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const payload: BookingRequest = {
        businessId: profile.businessId,
        ownerId: profile.ownerId,
        businessSlug: profile.slug,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        serviceName: serviceName.trim() || 'General Service Inquiry',
        preferredDate,
        description: description.trim(),
        status: 'new',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'bookings', bookingId), payload);
      setSubmitted(true);
    } catch (err) {
      setError(friendlyFirestoreMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f7f9f8] flex items-center justify-center p-6">
        <Loader2 className="w-6 h-6 animate-spin text-[#047857]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#f7f9f8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#dfe5e2] rounded-xl p-8 text-center">
          <h1 className="text-xl font-bold text-[#0f1f1b]">Booking page unavailable</h1>
          <p className="text-sm text-[#52605b] mt-2">{error || 'Please check the link shared with you.'}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#047857] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Visit ServiceFlow Africa
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f9f8] py-8 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        {/* Business Profile Header */}
        <div className="bg-[#0f1f1b] text-white rounded-xl p-6 sm:p-8 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            {profile.logoUrl && (
              <img
                src={profile.logoUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-cover bg-white shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-300">{profile.category}</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">{profile.name}</h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/75 mt-2">
                {profile.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {profile.city}
                  </span>
                )}
                {profile.workingHours && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {profile.workingHours}
                  </span>
                )}
                {profile.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" /> {profile.phone}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Services list */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
              <h2 className="text-base font-bold text-[#0f1f1b] mb-3">Available Services</h2>
              {profile.services && profile.services.length > 0 ? (
                <div className="divide-y divide-[#edf2ef]">
                  {profile.services.map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setServiceName(svc.name)}
                      className={`w-full text-left py-3 first:pt-1 last:pb-1 transition-colors cursor-pointer ${
                        serviceName === svc.name ? 'text-[#047857]' : 'text-[#111c18]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm font-semibold">{svc.name}</span>
                        <span className="font-mono text-sm font-semibold tabular-nums shrink-0">
                          {formatMoney(svc.price, profile.currency)}
                        </span>
                      </div>
                      {svc.description && (
                        <p className="text-xs text-[#52605b] mt-0.5 leading-relaxed">{svc.description}</p>
                      )}
                      {svc.duration && (
                        <p className="text-xs text-[#7c8a85] mt-0.5">Est. duration: {svc.duration}</p>
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#52605b]">
                  Describe the service you need in the booking request form and the team will respond with pricing and confirmation.
                </p>
              )}
            </div>
          </div>

          {/* Booking Request Form */}
          <div className="lg:col-span-7">
            <div className="bg-white border border-[#dfe5e2] rounded-xl p-6">
              {submitted ? (
                <div className="py-6 text-center">
                  <CheckCircle2 className="w-12 h-12 text-[#047857] mx-auto mb-3" />
                  <h2 className="text-xl font-bold text-[#0f1f1b]">Booking request received</h2>
                  <p className="text-sm text-[#52605b] mt-2 max-w-md mx-auto leading-relaxed">
                    Your request has been sent straight to <strong>{profile.name}</strong>’s dashboard. Your appointment is pending confirmation directly from the business.
                  </p>
                  <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                    {profile.phone && (
                      <a
                        href={buildWhatsAppUrl(
                          profile.phone,
                          `Hello ${profile.name}, I just submitted a booking request for ${serviceName} on ${preferredDate}. My name is ${customerName}.`,
                          profile.country
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={btnPrimary}
                      >
                        Message on WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setCustomerName('');
                        setCustomerPhone('');
                        setCustomerEmail('');
                        setDescription('');
                      }}
                      className="text-sm font-semibold text-[#52605b] hover:text-[#0f1f1b] px-4 py-2 cursor-pointer"
                    >
                      Submit another request
                    </button>
                  </div>
                </div>
              ) : !profile.bookingEnabled ? (
                <div className="py-8 text-center">
                  <h2 className="text-lg font-bold text-[#0f1f1b]">Online bookings are currently paused</h2>
                  <p className="text-sm text-[#52605b] mt-2">
                    Please contact {profile.name} directly{profile.phone ? ` on ${profile.phone}` : ''}.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-bold text-[#0f1f1b]">Request a service booking</h2>
                    <p className="text-xs text-[#52605b] mt-0.5">
                      This submits a real booking request — the business will confirm availability and final cost.
                    </p>
                  </div>

                  {error && (
                    <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {error}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <FieldLabel htmlFor="bk-name" label="Your full name" required />
                      <input
                        id="bk-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className={inputClass}
                        required
                        maxLength={120}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="bk-phone" label="Phone / WhatsApp" required />
                      <input
                        id="bk-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className={inputClass}
                        required
                        maxLength={40}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <FieldLabel htmlFor="bk-email" label="Email address (optional)" />
                      <input
                        id="bk-email"
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className={inputClass}
                        maxLength={160}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="bk-date" label="Preferred date" required />
                      <input
                        id="bk-date"
                        type="date"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className={inputClass}
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <FieldLabel htmlFor="bk-service" label="Service needed" required />
                    <input
                      id="bk-service"
                      type="text"
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      placeholder="e.g. AC Servicing, Solar Inverter Inspection"
                      className={inputClass}
                      required
                      maxLength={120}
                    />
                  </div>

                  <div>
                    <FieldLabel htmlFor="bk-desc" label="Job location & description" />
                    <textarea
                      id="bk-desc"
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Share your address, equipment details, or preferred time window..."
                      className={inputClass}
                      maxLength={1000}
                    />
                  </div>

                  <button type="submit" disabled={submitting} className={`${btnPrimary} w-full py-3`}>
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    Submit Booking Request
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-[#7c8a85] mt-8">
          Powered by{' '}
          <button type="button" onClick={() => navigate('/')} className="font-semibold text-[#047857] hover:underline cursor-pointer">
            ServiceFlow Africa
          </button>
        </p>
      </div>
    </div>
  );
}
