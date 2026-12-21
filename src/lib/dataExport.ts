import type {
  BookingRequest,
  Business,
  BusinessMember,
  BusinessService,
  Customer,
  CustomerPayment,
  Invoice,
  Job,
  Quotation,
} from '../types/models';
import { sanitizeCsvCell } from './format';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportWorkspaceJson(payload: {
  business: Business;
  customers: Customer[];
  quotations: Quotation[];
  invoices: Invoice[];
  jobs: Job[];
  payments: CustomerPayment[];
  members: BusinessMember[];
  services: BusinessService[];
  bookings: BookingRequest[];
}): void {
  const safeName = (payload.business.slug || 'serviceflow-workspace').replace(/[^a-z0-9-]/gi, '');
  const stamp = new Date().toISOString().slice(0, 10);
  const data = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      platform: 'ServiceFlow Africa',
      ...payload,
    },
    null,
    2
  );
  triggerDownload(`${safeName}-backup-${stamp}.json`, data, 'application/json');
}

export function exportInvoicesCsv(business: Business, invoices: Invoice[]): void {
  const headers = ['Invoice #', 'Customer', 'Status', 'Total', 'Amount Paid', 'Balance Due', 'Due Date', 'Created'];
  const rows = invoices.map((i) => [
    i.invoiceNumber,
    i.customerName,
    i.status,
    i.total,
    i.amountPaid,
    i.balanceDue,
    i.dueDate || '',
    i.createdAt,
  ]);
  const csv = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
  ].join('\n');
  triggerDownload(`${business.slug}-invoices.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportCustomersCsv(business: Business, customers: Customer[]): void {
  const headers = ['Name', 'Phone', 'Email', 'Address', 'Notes', 'Created'];
  const rows = customers.map((c) => [
    c.name,
    c.phone,
    c.email || '',
    c.address || '',
    c.notes || '',
    c.createdAt,
  ]);
  const csv = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
  ].join('\n');
  triggerDownload(`${business.slug}-customers.csv`, csv, 'text/csv;charset=utf-8');
}
