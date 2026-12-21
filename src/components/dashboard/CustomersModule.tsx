import React, { useMemo, useState } from 'react';
import { Plus, Search, MessageSquare, Pencil, Trash2, Eye, Loader2 } from 'lucide-react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { buildWhatsAppUrl, formatDate, formatMoney, friendlyFirestoreMessage } from '../../lib/format';
import { useApp } from '../../contexts/AppContext';
import type { Business, Customer, CustomerPayment, Invoice, Job, Quotation } from '../../types/models';
import { btnDanger, btnPrimary, btnSecondary, EmptyState, FieldLabel, inputClass, Modal } from '../UiPrimitives';

interface Props {
  business: Business;
  customers: Customer[];
  invoices: Invoice[];
  quotations: Quotation[];
  jobs: Job[];
  payments: CustomerPayment[];
  onRefresh: () => Promise<void>;
}

export function CustomersModule({ business, customers, invoices, quotations, jobs, payments, onRefresh }: Props) {
  const { user, effectivePlan, notify, navigate } = useApp();
  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'owing' | 'clear'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const invForCust = invoices.filter((i) => i.customerId === c.id && i.status !== 'cancelled');
      const liveBalance = invForCust.reduce((acc, i) => acc + Math.max(0, i.balanceDue), 0);
      if (balanceFilter === 'owing' && liveBalance <= 0) return false;
      if (balanceFilter === 'clear' && liveBalance > 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      );
    });
  }, [customers, invoices, search, balanceFilter]);

  const openCreate = () => {
    if (customers.length >= effectivePlan.limits.customers) {
      notify(`Your ${effectivePlan.name} plan allows up to ${effectivePlan.limits.customers} customers. Upgrade to add more.`, 'error');
      navigate('/dashboard?tab=billing');
      return;
    }
    setEditing(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email || '');
    setAddress(c.address || '');
    setNotes(c.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.id || !user) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      if (editing?.id) {
        await updateDoc(doc(db, 'businesses', business.id, 'customers', editing.id), {
          businessId: business.id,
          ownerId: business.ownerId,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          notes: notes.trim(),
          totalBilled: editing.totalBilled,
          totalPaid: editing.totalPaid,
          outstandingBalance: editing.outstandingBalance,
          createdAt: editing.createdAt,
          updatedAt: now,
        });
        notify('Customer updated.', 'success');
      } else {
        const id = `cust-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const payload: Customer = {
          businessId: business.id,
          ownerId: business.ownerId,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          notes: notes.trim(),
          totalBilled: 0,
          totalPaid: 0,
          outstandingBalance: 0,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'businesses', business.id, 'customers', id), payload);
        notify('Customer added to CRM.', 'success');
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `businesses/${business.id}/customers`);
      } catch (wrapped) {
        notify(friendlyFirestoreMessage(wrapped), 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Customer) => {
    if (!business.id || !c.id) return;
    try {
      await deleteDoc(doc(db, 'businesses', business.id, 'customers', c.id));
      notify('Customer removed.', 'info');
      setViewing(null);
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const getCustomerStats = (customerId?: string) => {
    const custInvoices = invoices.filter((i) => i.customerId === customerId && i.status !== 'cancelled');
    const billed = custInvoices.reduce((s, i) => s + i.total, 0);
    const paid = custInvoices.reduce((s, i) => s + i.amountPaid, 0);
    const balance = custInvoices.reduce((s, i) => s + Math.max(0, i.balanceDue), 0);
    return { billed, paid, balance, custInvoices };
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0f1f1b]">Customers</h2>
          <p className="text-xs text-[#52605b] mt-0.5">
            {customers.length} of {effectivePlan.limits.customers > 5000 ? 'Unlimited' : effectivePlan.limits.customers} records used
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#7c8a85] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, or email..."
            className={`${inputClass} pl-9`}
          />
        </div>
        <div className="inline-flex items-center gap-1 p-1 bg-[#edf2ef] rounded-lg self-start">
          {[
            { id: 'all', label: 'All' },
            { id: 'owing', label: 'Owing Balance' },
            { id: 'clear', label: 'Paid Up' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBalanceFilter(t.id as 'all' | 'owing' | 'clear')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                balanceFilter === t.id ? 'bg-white text-[#0f1f1b] shadow-sm' : 'text-[#52605b]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={customers.length === 0 ? 'No customers added yet' : 'No matching customers'}
          description={
            customers.length === 0
              ? 'Save your first customer to start sending quotations, tracking jobs, and recording invoice payments.'
              : 'Try adjusting your search or balance filter.'
          }
          actionLabel={customers.length === 0 ? 'Add First Customer' : undefined}
          onAction={customers.length === 0 ? openCreate : undefined}
        />
      ) : (
        <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2] text-xs font-semibold text-[#52605b]">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4 text-right">Billed</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ef] tabular-nums">
                {filtered.map((c) => {
                  const stats = getCustomerStats(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-[#f7f9f8]/60">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#111c18]">{c.name}</p>
                        {c.email && <p className="text-xs text-[#52605b]">{c.email}</p>}
                      </td>
                      <td className="py-3 px-4 text-[#52605b] whitespace-nowrap">{c.phone}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs">{formatMoney(stats.billed, business.currency)}</td>
                      <td className={`py-3 px-4 text-right font-mono text-xs font-semibold ${stats.balance > 0 ? 'text-[#b45309]' : 'text-[#15803d]'}`}>
                        {formatMoney(stats.balance, business.currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewing(c)}
                            className="p-2 text-[#52605b] hover:text-[#0f1f1b] hover:bg-[#edf2ef] rounded-lg cursor-pointer"
                            title="View history"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <a
                            href={buildWhatsAppUrl(c.phone, `Hello ${c.name}, reaching out from ${business.name}.`, business.country)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 text-[#047857] hover:bg-[#ecfdf5] rounded-lg"
                            title="WhatsApp customer"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="p-2 text-[#52605b] hover:text-[#0f1f1b] hover:bg-[#edf2ef] rounded-lg cursor-pointer"
                            title="Edit customer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Customer' : 'Add New Customer'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <FieldLabel label="Full name / Company" required />
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required maxLength={120} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Phone / WhatsApp" required />
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} required maxLength={40} />
            </div>
            <div>
              <FieldLabel label="Email address" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} maxLength={160} />
            </div>
          </div>
          <div>
            <FieldLabel label="Address / Service location" />
            <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className={inputClass} maxLength={240} />
          </div>
          <div>
            <FieldLabel label="Internal customer notes" />
            <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} maxLength={1000} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer History Modal */}
      <Modal
        open={Boolean(viewing)}
        title={viewing?.name || 'Customer History'}
        subtitle={viewing ? `${viewing.phone}${viewing.email ? ` · ${viewing.email}` : ''}` : undefined}
        onClose={() => setViewing(null)}
        maxWidth="max-w-2xl"
      >
        {viewing && (() => {
          const stats = getCustomerStats(viewing.id);
          const custQuotes = quotations.filter((q) => q.customerId === viewing.id);
          const custJobs = jobs.filter((j) => j.customerId === viewing.id);
          const custPayments = payments.filter((p) => p.customerId === viewing.id);
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-3 gap-3 bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg p-4 tabular-nums">
                <div>
                  <p className="text-xs text-[#52605b]">Total Billed</p>
                  <p className="font-mono font-bold text-[#111c18] mt-0.5">{formatMoney(stats.billed, business.currency)}</p>
                </div>
                <div>
                  <p className="text-xs text-[#52605b]">Total Paid</p>
                  <p className="font-mono font-bold text-[#15803d] mt-0.5">{formatMoney(stats.paid, business.currency)}</p>
                </div>
                <div>
                  <p className="text-xs text-[#52605b]">Outstanding</p>
                  <p className="font-mono font-bold text-[#b45309] mt-0.5">{formatMoney(stats.balance, business.currency)}</p>
                </div>
              </div>

              {viewing.address && <p className="text-[#52605b]"><strong className="text-[#111c18]">Address:</strong> {viewing.address}</p>}
              {viewing.notes && <p className="text-[#52605b]"><strong className="text-[#111c18]">Notes:</strong> {viewing.notes}</p>}

              <div className="border-t border-[#dfe5e2] pt-4">
                <h4 className="font-bold text-[#111c18] mb-2">Service Records &amp; Jobs ({custJobs.length})</h4>
                {custJobs.length === 0 ? <p className="text-xs text-[#52605b]">No jobs linked yet.</p> : (
                  <div className="space-y-1.5">
                    {custJobs.map((j) => (
                      <div key={j.id} className="flex justify-between text-xs py-1.5 border-b border-[#edf2ef]">
                        <span className="font-medium">{j.title}</span>
                        <span className="text-[#52605b]">{j.status} · {formatDate(j.scheduledDate || j.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-[#dfe5e2] pt-4">
                <h4 className="font-bold text-[#111c18] mb-2">Quotations ({custQuotes.length})</h4>
                {custQuotes.length === 0 ? <p className="text-xs text-[#52605b]">No quotations yet.</p> : (
                  <div className="space-y-1.5">
                    {custQuotes.map((q) => (
                      <div key={q.id} className="flex justify-between text-xs py-1.5 border-b border-[#edf2ef] tabular-nums">
                        <span className="font-mono font-medium">{q.quoteNumber}</span>
                        <span>{formatMoney(q.total, business.currency)} · {q.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-[#dfe5e2] pt-4">
                <h4 className="font-bold text-[#111c18] mb-2">Payment History ({custPayments.length})</h4>
                {custPayments.length === 0 ? <p className="text-xs text-[#52605b]">No payments recorded yet.</p> : (
                  <div className="space-y-1.5">
                    {custPayments.map((p) => (
                      <div key={p.id} className="flex justify-between text-xs py-1.5 border-b border-[#edf2ef] tabular-nums">
                        <span>{p.invoiceNumber} · {p.method}</span>
                        <span className="font-mono font-semibold text-[#15803d]">{formatMoney(p.amount, p.currency)} · {formatDate(p.paidAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center pt-4 border-t border-[#dfe5e2]">
                <button type="button" onClick={() => handleDelete(viewing)} className={btnDanger}>
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Customer
                </button>
                <button type="button" onClick={() => setViewing(null)} className={btnSecondary}>Close</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
