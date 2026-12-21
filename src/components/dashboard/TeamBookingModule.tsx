import React, { useState } from 'react';
import { Plus, Trash2, Copy, ExternalLink, Loader2, CheckCircle2 } from 'lucide-react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatDate, formatMoney, friendlyFirestoreMessage } from '../../lib/format';
import { useApp } from '../../contexts/AppContext';
import type {
  BookingRequest,
  Business,
  BusinessMember,
  BusinessService,
  Job,
  PublicProfile,
  TeamRole,
} from '../../types/models';
import { btnPrimary, btnSecondary, EmptyState, FieldLabel, inputClass, Modal, PlanGateNotice, StatusText } from '../UiPrimitives';

interface Props {
  mode: 'team' | 'booking';
  business: Business;
  members: BusinessMember[];
  services: BusinessService[];
  bookings: BookingRequest[];
  jobs: Job[];
  onRefresh: () => Promise<void>;
}

export function TeamBookingModule({ mode, business, members, services, bookings, jobs, onRefresh }: Props) {
  const { effectivePlan, notify, navigate } = useApp();

  // Team state
  const [memberOpen, setMemberOpen] = useState(false);
  const [mName, setMName] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mRole, setMRole] = useState<TeamRole>('Employee');
  const [saving, setSaving] = useState(false);

  // Service state
  const [svcOpen, setSvcOpen] = useState(false);
  const [sName, setSName] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sPrice, setSPrice] = useState('');
  const [sDuration, setSDuration] = useState('2 hours');

  const syncPublicProfile = async (nextServices: BusinessService[], nextBookingEnabled: boolean) => {
    if (!business.id) return;
    const pub: PublicProfile = {
      businessId: business.id,
      ownerId: business.ownerId,
      slug: business.slug,
      name: business.name,
      category: business.category,
      country: business.country,
      currency: business.currency,
      city: business.city || '',
      phone: business.phone || '',
      workingHours: business.workingHours || '',
      ...(business.logoUrl ? { logoUrl: business.logoUrl } : {}),
      bookingEnabled: nextBookingEnabled,
      services: nextServices
        .filter((s) => s.active)
        .slice(0, 30)
        .map((s) => ({
          id: s.id || s.name,
          name: s.name,
          description: s.description || '',
          price: s.price,
          duration: s.duration || '',
        })),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'publicProfiles', business.slug), pub);
  };

  if (mode === 'booking' && !effectivePlan.limits.bookingPage) {
    return (
      <PlanGateNotice
        featureName="Public Business Booking Page"
        requiredPlan="Professional"
        onUpgrade={() => navigate('/dashboard?tab=billing')}
      />
    );
  }

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.id) return;
    if (members.length >= effectivePlan.limits.employees) {
      notify(`Your ${effectivePlan.name} plan allows up to ${effectivePlan.limits.employees} team records.`, 'error');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = `mem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const docData: BusinessMember = {
        businessId: business.id,
        ownerId: business.ownerId,
        name: mName.trim(),
        email: mEmail.trim().toLowerCase(),
        phone: mPhone.trim(),
        role: mRole,
        status: 'invited',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'businesses', business.id, 'members', id), docData);
      notify('Team member added.', 'success');
      setMemberOpen(false);
      setMName('');
      setMEmail('');
      setMPhone('');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMember = async (member: BusinessMember) => {
    if (!business.id || !member.id) return;
    if (member.role === 'Owner') {
      notify('Workspace owner cannot be removed.', 'error');
      return;
    }
    try {
      await deleteDoc(doc(db, 'businesses', business.id, 'members', member.id));
      notify('Team member removed.', 'info');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.id) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = `svc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const newSvc: BusinessService = {
        id,
        businessId: business.id,
        ownerId: business.ownerId,
        name: sName.trim(),
        description: sDesc.trim(),
        price: Math.max(0, Number(sPrice || 0)),
        duration: sDuration.trim(),
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      const { id: _ignore, ...payload } = newSvc;
      await setDoc(doc(db, 'businesses', business.id, 'services', id), payload);
      await syncPublicProfile([...services, newSvc], business.bookingEnabled);
      notify('Service added & published to booking page.', 'success');
      setSvcOpen(false);
      setSName('');
      setSDesc('');
      setSPrice('');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteService = async (svc: BusinessService) => {
    if (!business.id || !svc.id) return;
    try {
      await deleteDoc(doc(db, 'businesses', business.id, 'services', svc.id));
      await syncPublicProfile(services.filter((s) => s.id !== svc.id), business.bookingEnabled);
      notify('Service removed from booking page.', 'info');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const toggleBookingEnabled = async () => {
    if (!business.id) return;
    const next = !business.bookingEnabled;
    try {
      await updateDoc(doc(db, 'businesses', business.id), {
        bookingEnabled: next,
        updatedAt: new Date().toISOString(),
      });
      await syncPublicProfile(services, next);
      notify(next ? 'Public booking page enabled.' : 'Public booking page paused.', 'success');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const convertBookingToJob = async (b: BookingRequest) => {
    if (!business.id || !b.id) return;
    try {
      const now = new Date().toISOString();
      const jobId = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const job: Job = {
        businessId: business.id,
        ownerId: business.ownerId,
        title: b.serviceName,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        scheduledDate: b.preferredDate,
        description: b.description || '',
        priority: 'medium',
        status: 'Scheduled',
        notes: `Converted from online booking request (${b.customerEmail || 'no email'}).`,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'businesses', business.id, 'jobs', jobId), job);
      await updateDoc(doc(db, 'bookings', b.id), { status: 'converted', updatedAt: now });
      notify('Booking converted into a scheduled job!', 'success');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const bookingUrl = `${window.location.origin}/book/${business.slug}`;

  if (mode === 'team') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0f1f1b]">Team &amp; Roles</h2>
            <p className="text-xs text-[#52605b] mt-0.5">
              {members.length} of {effectivePlan.limits.employees} team records on {effectivePlan.name} plan
            </p>
          </div>
          <button type="button" onClick={() => setMemberOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" />
            Add Employee
          </button>
        </div>

        <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2] text-xs font-semibold text-[#52605b]">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4 text-right">Assigned Jobs</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ef] tabular-nums">
                {members.map((m) => {
                  const assigned = jobs.filter((j) => j.assigneeId === m.id);
                  const completed = assigned.filter((j) => j.status === 'Completed').length;
                  return (
                    <tr key={m.id}>
                      <td className="py-3 px-4 font-semibold">{m.name}</td>
                      <td className="py-3 px-4 text-xs text-[#52605b]">{m.email}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#047857]">{m.role}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs">{assigned.length} ({completed} done)</td>
                      <td className="py-3 px-4">
                        <StatusText label={m.status} tone={m.status === 'active' ? 'good' : 'warn'} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {m.role !== 'Owner' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <Modal open={memberOpen} title="Add Team Member" onClose={() => setMemberOpen(false)}>
          <form onSubmit={handleAddMember} className="space-y-4">
            <div>
              <FieldLabel label="Full name" required />
              <input type="text" value={mName} onChange={(e) => setMName(e.target.value)} className={inputClass} required maxLength={120} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel label="Email" required />
                <input type="email" value={mEmail} onChange={(e) => setMEmail(e.target.value)} className={inputClass} required maxLength={160} />
              </div>
              <div>
                <FieldLabel label="Phone" />
                <input type="tel" value={mPhone} onChange={(e) => setMPhone(e.target.value)} className={inputClass} maxLength={40} />
              </div>
            </div>
            <div>
              <FieldLabel label="Role & Permissions" required />
              <select value={mRole} onChange={(e) => setMRole(e.target.value as TeamRole)} className={inputClass}>
                <option value="Employee">Employee — Job status &amp; completion updates</option>
                <option value="Manager">Manager — Scheduling &amp; customer coordination</option>
                <option value="Administrator">Administrator — Full operational access</option>
              </select>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setMemberOpen(false)} className={btnSecondary}>Cancel</button>
              <button type="submit" disabled={saving} className={btnPrimary}>
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Member
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // Public Booking Page Manager
  return (
    <div className="space-y-6">
      <div className="bg-[#0f1f1b] text-white rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-emerald-300">Shareable Public Booking Link</p>
          <p className="font-mono text-sm truncate mt-1">{bookingUrl}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(bookingUrl).then(() => notify('Booking link copied.', 'success'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/15 hover:bg-white/25 rounded-lg cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Link
          </button>
          <a
            href={`/book/${business.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white text-[#0f1f1b] hover:bg-[#edf2ef] rounded-lg"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Preview Page
          </a>
          <button
            type="button"
            onClick={toggleBookingEnabled}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-white/30 rounded-lg cursor-pointer"
          >
            {business.bookingEnabled ? 'Pause Bookings' : 'Enable Bookings'}
          </button>
        </div>
      </div>

      {/* Services Catalog */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-[#0f1f1b]">Published Services</h3>
          <button type="button" onClick={() => setSvcOpen(true)} className={btnPrimary}>
            <Plus className="w-4 h-4" />
            Add Service
          </button>
        </div>

        {services.length === 0 ? (
          <EmptyState
            title="No services published yet"
            description="Add your services and starting prices so customers can choose them on your public booking page."
            actionLabel="Add First Service"
            onAction={() => setSvcOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.map((svc) => (
              <div key={svc.id} className="bg-white border border-[#dfe5e2] rounded-xl p-4 flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#0f1f1b]">{svc.name}</h4>
                  <p className="font-mono text-xs font-semibold text-[#047857] mt-0.5 tabular-nums">
                    {formatMoney(svc.price, business.currency)}{svc.duration ? ` · ${svc.duration}` : ''}
                  </p>
                  {svc.description && <p className="text-xs text-[#52605b] mt-1">{svc.description}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteService(svc)}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Incoming Bookings */}
      <div className="space-y-3">
        <h3 className="font-display text-lg font-bold text-[#0f1f1b]">Incoming Booking Requests ({bookings.length})</h3>
        {bookings.length === 0 ? (
          <p className="text-sm text-[#52605b] bg-white border border-[#dfe5e2] rounded-xl p-6">
            Share your booking link above — new customer requests will appear here automatically.
          </p>
        ) : (
          <div className="bg-white border border-[#dfe5e2] rounded-xl divide-y divide-[#edf2ef]">
            {bookings.map((b) => (
              <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-bold text-[#0f1f1b]">
                    {b.serviceName} <span className="font-normal text-[#52605b]">· {b.customerName}</span>
                  </p>
                  <p className="text-xs text-[#52605b] mt-0.5">
                    {b.customerPhone} · Preferred date: {formatDate(b.preferredDate)}
                  </p>
                  {b.description && <p className="text-xs text-[#52605b] mt-1">{b.description}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusText label={b.status} tone={b.status === 'converted' ? 'good' : b.status === 'new' ? 'warn' : 'neutral'} />
                  {b.status === 'new' && (
                    <button
                      type="button"
                      onClick={() => convertBookingToJob(b)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#047857] hover:bg-[#065f46] rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Convert to Job
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={svcOpen} title="Add Public Service" onClose={() => setSvcOpen(false)}>
        <form onSubmit={handleAddService} className="space-y-4">
          <div>
            <FieldLabel label="Service name" required />
            <input type="text" value={sName} onChange={(e) => setSName(e.target.value)} placeholder="e.g. Split AC Full Servicing" className={inputClass} required maxLength={120} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label={`Starting price (${business.currency})`} required />
              <input type="number" min="0" value={sPrice} onChange={(e) => setSPrice(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <FieldLabel label="Estimated duration" />
              <input type="text" value={sDuration} onChange={(e) => setSDuration(e.target.value)} className={inputClass} maxLength={60} />
            </div>
          </div>
          <div>
            <FieldLabel label="Short description" />
            <textarea rows={2} value={sDesc} onChange={(e) => setSDesc(e.target.value)} className={inputClass} maxLength={400} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setSvcOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Publish Service
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
