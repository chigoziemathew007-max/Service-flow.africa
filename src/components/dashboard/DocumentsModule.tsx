import React, { useState } from 'react';
import {
  Plus,
  Download,
  MessageSquare,
  Mail,
  Copy,
  Trash2,
  ArrowRightLeft,
  Banknote,
  Loader2,
  Receipt,
} from 'lucide-react';
import { deleteDoc, doc, increment, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import {
  buildEmailUrl,
  buildWhatsAppUrl,
  formatDate,
  formatMoney,
  friendlyFirestoreMessage,
  makeDocNumber,
} from '../../lib/format';
import { downloadInvoicePdf, downloadQuotationPdf, downloadReceiptPdf } from '../../lib/pdf';
import { useApp } from '../../contexts/AppContext';
import type {
  Business,
  Customer,
  CustomerPayment,
  Invoice,
  InvoiceStatus,
  LineItem,
  Quotation,
  QuoteStatus,
} from '../../types/models';
import { btnPrimary, btnSecondary, EmptyState, FieldLabel, inputClass, Modal, StatusText } from '../UiPrimitives';

interface Props {
  mode: 'quotations' | 'invoices';
  business: Business;
  customers: Customer[];
  quotations: Quotation[];
  invoices: Invoice[];
  payments: CustomerPayment[];
  onRefresh: () => Promise<void>;
}

function emptyItem(): LineItem {
  return { id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, description: '', quantity: 1, unitPrice: 0, total: 0 };
}

export function DocumentsModule({ mode, business, customers, quotations, invoices, payments, onRefresh }: Props) {
  const { effectivePlan, notify, navigate } = useApp();
  const isQuote = mode === 'quotations';

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [items, setItems] = useState<LineItem[]>([emptyItem()]);
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(0);
  const [dateField, setDateField] = useState('');
  const [terms, setTerms] = useState(
    isQuote
      ? 'Quotation is valid for 14 days. 50% deposit required before work commences.'
      : business.paymentInstructions || ''
  );

  // Payment recording modal (invoices only)
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');
  const [recordingPay, setRecordingPay] = useState(false);

  const subtotal = items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.unitPrice || 0), 0);
  const safeDiscount = Math.max(0, Math.min(subtotal, Number(discount || 0)));
  const taxable = Math.max(0, subtotal - safeDiscount);
  const taxAmount = taxable * (Math.max(0, Math.min(100, Number(taxRate || 0))) / 100);
  const total = taxable + taxAmount;

  const updateItem = (idx: number, patch: Partial<LineItem>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        next.total = Number(next.quantity || 0) * Number(next.unitPrice || 0);
        return next;
      })
    );
  };

  const openCreate = () => {
    const monthlyLimit = isQuote ? effectivePlan.limits.quotationsPerMonth : effectivePlan.limits.invoicesPerMonth;
    const count = isQuote ? quotations.length : invoices.length;
    if (count >= monthlyLimit) {
      notify(`Your ${effectivePlan.name} plan allows up to ${monthlyLimit} ${mode}. Upgrade to create more.`, 'error');
      navigate('/dashboard?tab=billing');
      return;
    }
    setCustomerId(customers[0]?.id || '');
    setItems([emptyItem()]);
    setDiscount(0);
    setTaxRate(0);
    const defaultDate = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
    setDateField(defaultDate);
    setTerms(
      isQuote
        ? 'Quotation valid for 14 days. Work begins upon confirmation and deposit.'
        : [
            business.bankName ? `Bank: ${business.bankName}` : '',
            business.accountName ? `Account Name: ${business.accountName}` : '',
            business.accountNumber ? `Account Number: ${business.accountNumber}` : '',
          ]
            .filter(Boolean)
            .join('\n')
    );
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.id) return;
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) {
      notify('Please add and select a customer first.', 'error');
      return;
    }
    const cleanItems = items
      .filter((i) => i.description.trim())
      .map((i) => ({
        id: i.id,
        description: i.description.trim(),
        quantity: Math.max(0.01, Number(i.quantity || 1)),
        unitPrice: Math.max(0, Number(i.unitPrice || 0)),
        total: Math.max(0, Number(i.quantity || 1) * Number(i.unitPrice || 0)),
      }));
    if (cleanItems.length === 0) {
      notify('Add at least one line item description.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      if (isQuote) {
        const nextSeq = (business.quoteSeq || 0) + 1;
        const quoteNumber = makeDocNumber('QT', nextSeq);
        const id = `qt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const payload: Quotation = {
          businessId: business.id,
          ownerId: business.ownerId,
          quoteNumber,
          customerId: customer.id || '',
          customerName: customer.name,
          customerPhone: customer.phone,
          customerEmail: customer.email || '',
          items: cleanItems,
          subtotal,
          discount: safeDiscount,
          taxRate: Number(taxRate || 0),
          taxAmount,
          total,
          expiryDate: dateField,
          terms: terms.trim(),
          status: 'draft',
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'businesses', business.id, 'quotations', id), payload);
        await updateDoc(doc(db, 'businesses', business.id), { quoteSeq: increment(1), updatedAt: now });
        notify(`Quotation ${quoteNumber} created.`, 'success');
      } else {
        const nextSeq = (business.invoiceSeq || 0) + 1;
        const invoiceNumber = makeDocNumber('INV', nextSeq);
        const id = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const payload: Invoice = {
          businessId: business.id,
          ownerId: business.ownerId,
          invoiceNumber,
          customerId: customer.id || '',
          customerName: customer.name,
          customerPhone: customer.phone,
          customerEmail: customer.email || '',
          items: cleanItems,
          subtotal,
          discount: safeDiscount,
          taxRate: Number(taxRate || 0),
          taxAmount,
          total,
          amountPaid: 0,
          balanceDue: total,
          dueDate: dateField,
          paymentInstructions: terms.trim(),
          status: 'sent',
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'businesses', business.id, 'invoices', id), payload);
        await updateDoc(doc(db, 'businesses', business.id), { invoiceSeq: increment(1), updatedAt: now });
        notify(`Invoice ${invoiceNumber} created.`, 'success');
      }
      setCreateOpen(false);
      await onRefresh();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `businesses/${business.id}/${mode}`);
      } catch (wrapped) {
        notify(friendlyFirestoreMessage(wrapped), 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleQuoteStatus = async (q: Quotation, status: QuoteStatus) => {
    if (!business.id || !q.id) return;
    try {
      await updateDoc(doc(db, 'businesses', business.id, 'quotations', q.id), {
        status,
        updatedAt: new Date().toISOString(),
      });
      notify(`Quotation marked ${status}.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const convertQuoteToInvoice = async (q: Quotation) => {
    if (!business.id) return;
    try {
      const now = new Date().toISOString();
      const nextSeq = (business.invoiceSeq || 0) + 1;
      const invoiceNumber = makeDocNumber('INV', nextSeq);
      const id = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const payload: Invoice = {
        businessId: business.id,
        ownerId: business.ownerId,
        invoiceNumber,
        customerId: q.customerId,
        customerName: q.customerName,
        customerPhone: q.customerPhone || '',
        customerEmail: q.customerEmail || '',
        items: q.items,
        subtotal: q.subtotal,
        discount: q.discount,
        taxRate: q.taxRate,
        taxAmount: q.taxAmount,
        total: q.total,
        amountPaid: 0,
        balanceDue: q.total,
        dueDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
        paymentInstructions: [
          business.bankName ? `Bank: ${business.bankName}` : '',
          business.accountName ? `Account Name: ${business.accountName}` : '',
          business.accountNumber ? `Account Number: ${business.accountNumber}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        status: 'sent',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'businesses', business.id, 'invoices', id), payload);
      await updateDoc(doc(db, 'businesses', business.id), { invoiceSeq: increment(1), updatedAt: now });
      if (q.id) {
        await updateDoc(doc(db, 'businesses', business.id, 'quotations', q.id), {
          status: 'accepted',
          updatedAt: now,
        });
      }
      notify(`Converted to Invoice ${invoiceNumber}.`, 'success');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business.id || !payInvoice?.id) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid payment amount greater than zero.', 'error');
      return;
    }
    setRecordingPay(true);
    try {
      const now = new Date().toISOString();
      const paymentId = `pay-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const paymentDoc: CustomerPayment = {
        businessId: business.id,
        ownerId: business.ownerId,
        invoiceId: payInvoice.id,
        invoiceNumber: payInvoice.invoiceNumber,
        customerId: payInvoice.customerId,
        customerName: payInvoice.customerName,
        amount: amt,
        currency: business.currency,
        method: payMethod,
        reference: payRef.trim(),
        recordedType: 'manual_recorded',
        notes: payNotes.trim(),
        paidAt: payDate,
        createdAt: now,
      };
      await setDoc(doc(db, 'businesses', business.id, 'payments', paymentId), paymentDoc);

      const newAmountPaid = payInvoice.amountPaid + amt;
      const newBalance = Math.max(0, payInvoice.total - newAmountPaid);
      const newStatus: InvoiceStatus = newBalance <= 0 ? 'paid' : 'partial';
      await updateDoc(doc(db, 'businesses', business.id, 'invoices', payInvoice.id), {
        amountPaid: newAmountPaid,
        balanceDue: newBalance,
        status: newStatus,
        updatedAt: now,
      });

      notify(`Recorded manual payment of ${formatMoney(amt, business.currency)}.`, 'success');
      setPayInvoice(null);
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setRecordingPay(false);
    }
  };

  const handlePdfExport = (cb: () => void) => {
    if (!effectivePlan.limits.pdfExport) {
      notify('PDF export is available on Starter plan and above.', 'error');
      navigate('/dashboard?tab=billing');
      return;
    }
    cb();
    notify('PDF downloaded.', 'success');
  };

  const copySummary = (text: string) => {
    navigator.clipboard.writeText(text).then(() => notify('Link/summary copied.', 'success')).catch(() => notify('Could not copy.', 'error'));
  };

  const handleDeleteDoc = async (id?: string) => {
    if (!business.id || !id) return;
    try {
      await deleteDoc(doc(db, 'businesses', business.id, mode, id));
      notify(`${isQuote ? 'Quotation' : 'Invoice'} deleted.`, 'info');
      await onRefresh();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0f1f1b]">
            {isQuote ? 'Quotations' : 'Invoices & Receipts'}
          </h2>
          <p className="text-xs text-[#52605b] mt-0.5">
            {isQuote
              ? 'Create numbered estimates, export PDFs, share via WhatsApp, and convert accepted quotes into invoices.'
              : 'Invoices show your own bank instructions. Record partial or full payments manually after confirming receipt.'}
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          New {isQuote ? 'Quotation' : 'Invoice'}
        </button>
      </div>

      {isQuote ? (
        quotations.length === 0 ? (
          <EmptyState
            title="No quotations created yet"
            description="Generate your first professional quotation with automatic numbering, line items, discounts, and WhatsApp sharing."
            actionLabel={customers.length > 0 ? 'Create Quotation' : 'Add a Customer First'}
            onAction={() => (customers.length > 0 ? openCreate() : navigate('/dashboard?tab=customers'))}
          />
        ) : (
          <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2] text-xs font-semibold text-[#52605b]">
                    <th className="py-3 px-4">Quote #</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Valid Until</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ef] tabular-nums">
                  {quotations.map((q) => {
                    const shareText = `Hello ${q.customerName}, here is your quotation ${q.quoteNumber} from ${business.name} totalling ${formatMoney(q.total, business.currency)}. Valid until ${formatDate(q.expiryDate)}.`;
                    return (
                      <tr key={q.id} className="hover:bg-[#f7f9f8]/60">
                        <td className="py-3 px-4 font-mono text-xs font-semibold whitespace-nowrap">{q.quoteNumber}</td>
                        <td className="py-3 px-4 font-medium">{q.customerName}</td>
                        <td className="py-3 px-4 text-xs text-[#52605b] whitespace-nowrap">{formatDate(q.expiryDate)}</td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold">{formatMoney(q.total, business.currency)}</td>
                        <td className="py-3 px-4">
                          <select
                            value={q.status}
                            onChange={(e) => handleQuoteStatus(q, e.target.value as QuoteStatus)}
                            className="text-xs font-semibold bg-transparent border border-[#dfe5e2] rounded px-2 py-1 cursor-pointer"
                          >
                            <option value="draft">Draft</option>
                            <option value="sent">Sent</option>
                            <option value="accepted">Accepted</option>
                            <option value="rejected">Rejected</option>
                            <option value="expired">Expired</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handlePdfExport(() => downloadQuotationPdf(q, business))}
                              className="p-1.5 text-[#52605b] hover:text-[#0f1f1b] hover:bg-[#edf2ef] rounded cursor-pointer"
                              title="Download PDF"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <a
                              href={buildWhatsAppUrl(q.customerPhone || '', shareText, business.country)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-[#047857] hover:bg-[#ecfdf5] rounded"
                              title="Share on WhatsApp"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </a>
                            {q.customerEmail && (
                              <a
                                href={buildEmailUrl(q.customerEmail, `Quotation ${q.quoteNumber} from ${business.name}`, shareText)}
                                className="p-1.5 text-[#52605b] hover:bg-[#edf2ef] rounded"
                                title="Share via email"
                              >
                                <Mail className="w-4 h-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => copySummary(shareText)}
                              className="p-1.5 text-[#52605b] hover:bg-[#edf2ef] rounded cursor-pointer"
                              title="Copy share text"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => convertQuoteToInvoice(q)}
                              className="p-1.5 text-[#047857] hover:bg-[#ecfdf5] rounded cursor-pointer"
                              title="Convert to Invoice"
                            >
                              <ArrowRightLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDoc(q.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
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
        )
      ) : invoices.length === 0 ? (
        <EmptyState
          title="No invoices created yet"
          description="Create an invoice with your bank details, record partial or full payments, and download official receipts."
          actionLabel={customers.length > 0 ? 'Create Invoice' : 'Add a Customer First'}
          onAction={() => (customers.length > 0 ? openCreate() : navigate('/dashboard?tab=customers'))}
        />
      ) : (
        <div className="space-y-4">
          {invoices.some((i) => i.balanceDue > 0 && i.status !== 'cancelled') && (
            <div className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-xl p-4">
              <p className="text-xs font-bold text-[#0f1f1b] mb-2">
                Follow-Up Reminders ({invoices.filter((i) => i.balanceDue > 0 && i.status !== 'cancelled').length} unpaid)
              </p>
              <div className="flex flex-wrap gap-2">
                {invoices
                  .filter((i) => i.balanceDue > 0 && i.status !== 'cancelled')
                  .slice(0, 4)
                  .map((inv) => {
                    const remText = `Hello ${inv.customerName}, friendly reminder regarding invoice ${inv.invoiceNumber} from ${business.name}. Remaining balance: ${formatMoney(inv.balanceDue, business.currency)}. Due: ${formatDate(inv.dueDate)}.`;
                    return (
                      <div key={`rem-${inv.id}`} className="inline-flex items-center gap-2 bg-white border border-[#dfe5e2] rounded-lg px-3 py-1.5 text-xs">
                        <span className="font-mono font-semibold text-[#0f1f1b]">{inv.invoiceNumber}</span>
                        <span className="text-[#52605b]">{inv.customerName}</span>
                        <a
                          href={buildWhatsAppUrl(inv.customerPhone || '', remText, business.country)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#047857] font-semibold hover:underline"
                        >
                          WhatsApp
                        </a>
                        {inv.customerEmail && (
                          <a
                            href={buildEmailUrl(inv.customerEmail, `Payment Reminder: ${inv.invoiceNumber}`, remText)}
                            className="text-[#52605b] font-semibold hover:underline"
                          >
                            Email
                          </a>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
          <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2] text-xs font-semibold text-[#52605b]">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ef] tabular-nums">
                {invoices.map((inv) => {
                  const invPayments = payments.filter((p) => p.invoiceId === inv.id);
                  const waText = `Hello ${inv.customerName}, reminder for invoice ${inv.invoiceNumber} from ${business.name}. Total: ${formatMoney(inv.total, business.currency)}. Balance due: ${formatMoney(inv.balanceDue, business.currency)}. Due: ${formatDate(inv.dueDate)}.${business.accountNumber ? ` Pay to ${business.bankName} ${business.accountNumber} (${business.accountName}).` : ''}`;
                  return (
                    <tr key={inv.id} className="hover:bg-[#f7f9f8]/60">
                      <td className="py-3 px-4 font-mono text-xs font-semibold whitespace-nowrap">{inv.invoiceNumber}</td>
                      <td className="py-3 px-4 font-medium">{inv.customerName}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs">{formatMoney(inv.total, business.currency)}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#15803d]">{formatMoney(inv.amountPaid, business.currency)}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#b45309]">{formatMoney(inv.balanceDue, business.currency)}</td>
                      <td className="py-3 px-4">
                        <StatusText
                          label={inv.status}
                          tone={inv.status === 'paid' ? 'good' : inv.status === 'partial' || inv.status === 'sent' ? 'warn' : inv.status === 'overdue' ? 'bad' : 'neutral'}
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {inv.balanceDue > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayInvoice(inv);
                                setPayAmount(String(inv.balanceDue));
                                setPayRef('');
                                setPayNotes('');
                              }}
                              className="p-1.5 text-[#047857] hover:bg-[#ecfdf5] rounded cursor-pointer"
                              title="Record payment"
                            >
                              <Banknote className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePdfExport(() => downloadInvoicePdf(inv, business))}
                            className="p-1.5 text-[#52605b] hover:text-[#0f1f1b] hover:bg-[#edf2ef] rounded cursor-pointer"
                            title="Download Invoice PDF"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {invPayments.length > 0 && (
                            <button
                              type="button"
                              onClick={() => handlePdfExport(() => downloadReceiptPdf(invPayments[0], business))}
                              className="p-1.5 text-[#15803d] hover:bg-[#ecfdf5] rounded cursor-pointer"
                              title="Download Receipt PDF"
                            >
                              <Receipt className="w-4 h-4" />
                            </button>
                          )}
                          <a
                            href={buildWhatsAppUrl(inv.customerPhone || '', waText, business.country)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-[#047857] hover:bg-[#ecfdf5] rounded"
                            title="WhatsApp reminder"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(inv.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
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
        </div>
      )}

      {/* Create Quote / Invoice Modal */}
      <Modal
        open={createOpen}
        title={isQuote ? 'Create New Quotation' : 'Create New Invoice'}
        subtitle={`Auto-numbered in ${business.currency}`}
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel label="Customer" required />
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputClass} required>
                {customers.length === 0 && <option value="">No customers yet</option>}
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel label={isQuote ? 'Expiry Date' : 'Due Date'} required />
              <input type="date" value={dateField} onChange={(e) => setDateField(e.target.value)} className={inputClass} required />
            </div>
          </div>

          <div className="border-t border-[#dfe5e2] pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#111c18]">Service Line Items</span>
              <button
                type="button"
                onClick={() => items.length < 30 && setItems((p) => [...p, emptyItem()])}
                className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
              >
                + Add item
              </button>
            </div>
            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) => updateItem(idx, { description: e.target.value })}
                    className={`${inputClass} col-span-12 sm:col-span-6`}
                    required
                  />
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                    className={`${inputClass} col-span-4 sm:col-span-2 tabular-nums`}
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Price"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                    className={`${inputClass} col-span-6 sm:col-span-3 tabular-nums`}
                  />
                  <button
                    type="button"
                    disabled={items.length === 1}
                    onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                    className="col-span-2 sm:col-span-1 p-2 text-red-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg p-3 tabular-nums">
            <div>
              <FieldLabel label="Discount" />
              <input type="number" min="0" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className={inputClass} />
            </div>
            <div>
              <FieldLabel label="Tax (%)" />
              <input type="number" min="0" max="100" step="0.1" value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value))} className={inputClass} />
            </div>
            <div className="col-span-2 flex flex-col justify-end text-right pb-1">
              <span className="text-xs text-[#52605b]">Calculated Total</span>
              <span className="font-mono text-xl font-bold text-[#047857]">{formatMoney(total, business.currency)}</span>
            </div>
          </div>

          <div>
            <FieldLabel label={isQuote ? 'Terms & Conditions' : 'Payment Instructions (Your Own Bank)'} />
            <textarea rows={2} value={terms} onChange={(e) => setTerms(e.target.value)} className={inputClass} maxLength={600} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving || customers.length === 0} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save {isQuote ? 'Quotation' : 'Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Manual Payment Modal */}
      <Modal
        open={Boolean(payInvoice)}
        title={`Record Payment · ${payInvoice?.invoiceNumber || ''}`}
        subtitle="Marks this entry as Manually Recorded by your business"
        onClose={() => setPayInvoice(null)}
      >
        {payInvoice && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg p-3 text-xs flex justify-between tabular-nums">
              <span>Balance remaining:</span>
              <strong className="font-mono text-[#b45309]">{formatMoney(payInvoice.balanceDue, business.currency)}</strong>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPayAmount(String(Math.round(payInvoice.total * 0.5)))}
                className="px-2.5 py-1 bg-[#f7f9f8] border border-[#cfd7d3] rounded-md font-semibold hover:bg-[#edf2ef] cursor-pointer"
              >
                50% Deposit
              </button>
              <button
                type="button"
                onClick={() => setPayAmount(String(Math.round(payInvoice.total * 0.7)))}
                className="px-2.5 py-1 bg-[#f7f9f8] border border-[#cfd7d3] rounded-md font-semibold hover:bg-[#edf2ef] cursor-pointer"
              >
                70% Mobilization
              </button>
              <button
                type="button"
                onClick={() => setPayAmount(String(payInvoice.balanceDue))}
                className="px-2.5 py-1 bg-[#ecfdf5] border border-emerald-200 text-[#047857] rounded-md font-semibold cursor-pointer"
              >
                Full Balance
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel label={`Amount Received (${business.currency})`} required />
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                  required
                />
              </div>
              <div>
                <FieldLabel label="Date Received" required />
                <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className={inputClass} required />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel label="Payment Method" required />
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className={inputClass}>
                  <option>Bank Transfer</option>
                  <option>Cash</option>
                  <option>POS Card Terminal</option>
                  <option>Cheque</option>
                  <option>Mobile Money</option>
                </select>
              </div>
              <div>
                <FieldLabel label="Reference / Bank Alert ID" />
                <input type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} className={inputClass} maxLength={120} />
              </div>
            </div>
            <div>
              <FieldLabel label="Notes" />
              <input type="text" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} className={inputClass} maxLength={400} />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setPayInvoice(null)} className={btnSecondary}>Cancel</button>
              <button type="submit" disabled={recordingPay} className={btnPrimary}>
                {recordingPay && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm &amp; Record Payment
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
