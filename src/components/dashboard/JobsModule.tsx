import React, { useState } from 'react';
import { Plus, MessageSquare, Trash2, Upload, Loader2 } from 'lucide-react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { buildWhatsAppUrl, compressImageFile, formatDate, friendlyFirestoreMessage } from '../../lib/format';
import { useApp } from '../../contexts/AppContext';
import type { Business, BusinessMember, Customer, Job, JobPriority, JobStatus } from '../../types/models';
import { btnPrimary, btnSecondary, EmptyState, FieldLabel, inputClass, Modal, PlanGateNotice, StatusText } from '../UiPrimitives';

interface Props {
  business: Business;
  jobs: Job[];
  customers: Customer[];
  members: BusinessMember[];
  onRefresh: () => Promise<void>;
}

const STATUS_OPTIONS: JobStatus[] = ['Pending', 'Scheduled', 'In Progress', 'Completed', 'Cancelled'];

export function JobsModule({ business, jobs, customers, members, onRefresh }: Props) {
  const { effectivePlan, notify, navigate } = useApp();
  const [filter, setFilter] = useState<'all' | JobStatus>('all');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().slice(0, 10));
  const [deadline, setDeadline] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<JobPriority>('medium');
  const [notes, setNotes] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  if (!effectivePlan.limits.jobsModule) {
    return (
      <PlanGateNotice
        featureName="Job & Appointment Management"
        requiredPlan="Starter"
        onUpgrade={() => navigate('/dashboard?tab=billing')}
      />
    );
  }

  const filtered = filter === 'all' ? jobs : jobs.filter((j) => j.status === filter);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 640, 0.7);
      if (compressed.length > 240_000) {
        notify('Image is too large even after compression. Try a smaller photo.', 'error');
        return;
      }
      setPhotoUrl(compressed);
      notify('Photo attached & compressed for mobile upload.', 'success');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.id) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const cust = customers.find((c) => c.id === customerId);
      const assignee = members.find((m) => m.id === assigneeId);
      const id = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const payload: Job = {
        businessId: business.id,
        ownerId: business.ownerId,
        title: title.trim(),
        customerId: cust?.id || '',
        customerName: cust?.name || customerName.trim(),
        customerPhone: cust?.phone || customerPhone.trim(),
        assigneeId: assignee?.id || '',
        assigneeName: assignee?.name || '',
        scheduledDate,
        deadline,
        location: location.trim(),
        description: description.trim(),
        priority,
        status: 'Scheduled',
        notes: notes.trim(),
        photoUrl,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'businesses', business.id, 'jobs', id), payload);
      notify('Job scheduled.', 'success');
      setOpen(false);
      setTitle('');
      setDescription('');
      setNotes('');
      setPhotoUrl('');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (job: Job, status: JobStatus) => {
    if (!business.id || !job.id) return;
    try {
      await updateDoc(doc(db, 'businesses', business.id, 'jobs', job.id), {
        status,
        updatedAt: new Date().toISOString(),
      });
      notify(`Job moved to ${status}.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleDelete = async (id?: string) => {
    if (!business.id || !id) return;
    try {
      await deleteDoc(doc(db, 'businesses', business.id, 'jobs', id));
      notify('Job removed.', 'info');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0f1f1b]">Jobs &amp; Appointments</h2>
          <p className="text-xs text-[#52605b] mt-0.5">Assign staff, track progress, and share completion updates on WhatsApp.</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Schedule Job
        </button>
      </div>

      <div className="flex items-center gap-1 p-1 bg-[#edf2ef] rounded-lg overflow-x-auto no-scrollbar w-full sm:w-fit">
        {(['all', ...STATUS_OPTIONS] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              filter === s ? 'bg-white text-[#0f1f1b] shadow-sm' : 'text-[#52605b]'
            }`}
          >
            {s === 'all' ? `All (${jobs.length})` : s}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No jobs found"
          description="Schedule appointments, assign technicians, record locations, and track work through completion."
          actionLabel="Schedule First Job"
          onAction={() => setOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((job) => {
            const msg =
              job.status === 'Completed'
                ? `Hello ${job.customerName}, your job "${job.title}" has been completed by ${business.name}. Thank you for your business!`
                : `Hello ${job.customerName}, confirming your appointment with ${business.name} for "${job.title}" on ${formatDate(job.scheduledDate)}${job.location ? ` at ${job.location}` : ''}.`;
            return (
              <div key={job.id} className="bg-white border border-[#dfe5e2] rounded-xl p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#0f1f1b] truncate">{job.title}</h3>
                    <p className="text-xs text-[#52605b] mt-0.5">
                      {job.customerName} · {formatDate(job.scheduledDate)}
                    </p>
                  </div>
                  <StatusText
                    label={job.priority}
                    tone={job.priority === 'urgent' || job.priority === 'high' ? 'bad' : job.priority === 'medium' ? 'warn' : 'neutral'}
                  />
                </div>

                {job.location && <p className="text-xs text-[#52605b]">Location: <span className="text-[#111c18]">{job.location}</span></p>}
                {job.assigneeName && <p className="text-xs text-[#52605b]">Assigned to: <span className="text-[#111c18] font-medium">{job.assigneeName}</span></p>}
                {job.description && <p className="text-xs text-[#52605b] leading-relaxed">{job.description}</p>}
                {job.photoUrl && (
                  <img
                    src={job.photoUrl}
                    alt={job.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover rounded-lg border border-[#dfe5e2]"
                  />
                )}

                <div className="pt-3 mt-auto border-t border-[#edf2ef] flex items-center justify-between gap-2">
                  <select
                    value={job.status}
                    onChange={(e) => updateStatus(job, e.target.value as JobStatus)}
                    className="text-xs font-semibold bg-[#f7f9f8] border border-[#cfd7d3] rounded-md px-2.5 py-1.5 cursor-pointer"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1">
                    {job.customerPhone && (
                      <a
                        href={buildWhatsAppUrl(job.customerPhone, msg, business.country)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-[#047857] hover:bg-[#ecfdf5] rounded-lg"
                        title="Send WhatsApp update"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(job.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      title="Delete job"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} title="Schedule Job / Appointment" onClose={() => setOpen(false)} maxWidth="max-w-xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <FieldLabel label="Job title" required />
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 5kVA Solar Inverter Install" className={inputClass} required maxLength={140} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Select existing customer" />
              <select
                value={customerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCustomerId(id);
                  const found = customers.find((c) => c.id === id);
                  if (found) {
                    setCustomerName(found.name);
                    setCustomerPhone(found.phone);
                  }
                }}
                className={inputClass}
              >
                <option value="">Or type manually below</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label="Assign employee" />
              <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={inputClass}>
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                ))}
              </select>
            </div>
          </div>
          {!customerId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel label="Customer name" required />
                <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className={inputClass} required maxLength={120} />
              </div>
              <div>
                <FieldLabel label="Customer phone" />
                <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className={inputClass} maxLength={40} />
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <FieldLabel label="Appointment date" required />
              <input type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} className={inputClass} required />
            </div>
            <div>
              <FieldLabel label="Deadline" />
              <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={inputClass} />
            </div>
            <div>
              <FieldLabel label="Priority" />
              <select value={priority} onChange={(e) => setPriority(e.target.value as JobPriority)} className={inputClass}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <FieldLabel label="Job location" />
            <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Site address" className={inputClass} maxLength={240} />
          </div>
          <div>
            <FieldLabel label="Job description & internal notes" />
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} maxLength={1500} />
          </div>
          <div>
            <FieldLabel label="Job photo (compressed automatically)" />
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#f7f9f8] border border-[#cfd7d3] rounded-lg cursor-pointer hover:bg-[#edf2ef]">
              <Upload className="w-3.5 h-3.5" />
              {photoUrl ? 'Replace Photo' : 'Attach Photo'}
              <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Schedule Job
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
