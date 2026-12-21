import { jsPDF } from 'jspdf';
import type { Business, CurrencyCode, CustomerPayment, Invoice, Quotation } from '../types/models';
import { formatDate } from './format';

function pdfMoney(amount: number, currency: CurrencyCode): string {
  const code = currency === 'NGN' ? 'NGN ' : `${currency} `;
  return `${code}${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function drawHeader(doc: jsPDF, business: Business, docTitle: string, docNumber: string, status: string) {
  // Forest header band
  doc.setFillColor(15, 31, 27);
  doc.rect(0, 0, 210, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(business.name || 'ServiceFlow Business', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const subParts = [business.category, business.city, business.phone].filter(Boolean).join('  |  ');
  doc.text(subParts || business.email || '', 14, 22);
  if (business.rcNumber) {
    doc.text(`RC: ${business.rcNumber}`, 14, 28);
  }

  // Right-aligned doc title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(docTitle, 196, 15, { align: 'right' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(docNumber, 196, 22, { align: 'right' });
  doc.setTextColor(167, 243, 208);
  doc.text(`Status: ${status.toUpperCase()}`, 196, 28, { align: 'right' });
}

function drawTable(
  doc: jsPDF,
  startY: number,
  items: { description: string; quantity: number; unitPrice: number; total: number }[],
  currency: CurrencyCode
): number {
  let y = startY;
  doc.setFillColor(237, 242, 239);
  doc.rect(14, y, 182, 9, 'F');
  doc.setTextColor(17, 28, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Description', 17, y + 6);
  doc.text('Qty', 118, y + 6, { align: 'right' });
  doc.text('Unit Price', 152, y + 6, { align: 'right' });
  doc.text('Total', 193, y + 6, { align: 'right' });
  y += 14;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  items.forEach((item) => {
    const lines = doc.splitTextToSize(item.description || 'Service item', 88);
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(30, 41, 37);
    doc.text(lines, 17, y);
    doc.text(String(item.quantity), 118, y, { align: 'right' });
    doc.text(pdfMoney(item.unitPrice, currency), 152, y, { align: 'right' });
    doc.text(pdfMoney(item.total, currency), 193, y, { align: 'right' });
    const rowHeight = Math.max(8, lines.length * 5 + 3);
    y += rowHeight;
    doc.setDrawColor(226, 231, 228);
    doc.line(14, y - 3, 196, y - 3);
  });

  return y + 4;
}

export function downloadQuotationPdf(quote: Quotation, business: Business): void {
  const doc = new jsPDF();
  drawHeader(doc, business, 'QUOTATION', quote.quoteNumber, quote.status);

  doc.setTextColor(17, 28, 24);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('PREPARED FOR', 14, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(quote.customerName, 14, 52);
  doc.setFontSize(9);
  doc.setTextColor(82, 96, 91);
  if (quote.customerPhone) doc.text(quote.customerPhone, 14, 58);
  if (quote.customerEmail) doc.text(quote.customerEmail, 14, 63);

  doc.setTextColor(17, 28, 24);
  doc.setFont('helvetica', 'bold');
  doc.text('QUOTE DETAILS', 196, 46, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(82, 96, 91);
  doc.text(`Issued: ${formatDate(quote.createdAt)}`, 196, 52, { align: 'right' });
  doc.text(`Valid Until: ${formatDate(quote.expiryDate)}`, 196, 58, { align: 'right' });

  let y = drawTable(doc, 74, quote.items, business.currency);

  doc.setFontSize(9.5);
  doc.setTextColor(82, 96, 91);
  doc.text('Subtotal', 152, y, { align: 'right' });
  doc.setTextColor(17, 28, 24);
  doc.text(pdfMoney(quote.subtotal, business.currency), 193, y, { align: 'right' });
  y += 6;

  if (quote.discount > 0) {
    doc.setTextColor(82, 96, 91);
    doc.text('Discount', 152, y, { align: 'right' });
    doc.setTextColor(185, 28, 28);
    doc.text(`-${pdfMoney(quote.discount, business.currency)}`, 193, y, { align: 'right' });
    y += 6;
  }

  if (quote.taxAmount > 0) {
    doc.setTextColor(82, 96, 91);
    doc.text(`Tax (${quote.taxRate}%)`, 152, y, { align: 'right' });
    doc.setTextColor(17, 28, 24);
    doc.text(pdfMoney(quote.taxAmount, business.currency), 193, y, { align: 'right' });
    y += 6;
  }

  y += 2;
  doc.setFillColor(236, 253, 245);
  doc.rect(118, y - 5, 78, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(4, 120, 87);
  doc.text('TOTAL', 124, y + 1.5);
  doc.text(pdfMoney(quote.total, business.currency), 193, y + 1.5, { align: 'right' });

  if (quote.terms) {
    y += 18;
    doc.setTextColor(17, 28, 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Terms & Conditions', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(82, 96, 91);
    const termLines = doc.splitTextToSize(quote.terms, 180);
    doc.text(termLines, 14, y + 6);
  }

  doc.setTextColor(120, 130, 125);
  doc.setFontSize(8);
  doc.text(`Generated with ServiceFlow Africa · ${business.name}`, 105, 286, { align: 'center' });
  doc.save(`${quote.quoteNumber}.pdf`);
}

export function downloadInvoicePdf(invoice: Invoice, business: Business): void {
  const doc = new jsPDF();
  drawHeader(doc, business, 'INVOICE', invoice.invoiceNumber, invoice.status);

  doc.setTextColor(17, 28, 24);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 14, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(invoice.customerName, 14, 52);
  doc.setFontSize(9);
  doc.setTextColor(82, 96, 91);
  if (invoice.customerPhone) doc.text(invoice.customerPhone, 14, 58);
  if (invoice.customerEmail) doc.text(invoice.customerEmail, 14, 63);

  doc.setTextColor(17, 28, 24);
  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE DETAILS', 196, 46, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(82, 96, 91);
  doc.text(`Issued: ${formatDate(invoice.createdAt)}`, 196, 52, { align: 'right' });
  doc.text(`Due Date: ${formatDate(invoice.dueDate)}`, 196, 58, { align: 'right' });

  let y = drawTable(doc, 74, invoice.items, business.currency);

  doc.setFontSize(9.5);
  doc.setTextColor(82, 96, 91);
  doc.text('Subtotal', 152, y, { align: 'right' });
  doc.setTextColor(17, 28, 24);
  doc.text(pdfMoney(invoice.subtotal, business.currency), 193, y, { align: 'right' });
  y += 6;

  if (invoice.discount > 0) {
    doc.setTextColor(82, 96, 91);
    doc.text('Discount', 152, y, { align: 'right' });
    doc.setTextColor(185, 28, 28);
    doc.text(`-${pdfMoney(invoice.discount, business.currency)}`, 193, y, { align: 'right' });
    y += 6;
  }

  if (invoice.taxAmount > 0) {
    doc.setTextColor(82, 96, 91);
    doc.text(`Tax (${invoice.taxRate}%)`, 152, y, { align: 'right' });
    doc.setTextColor(17, 28, 24);
    doc.text(pdfMoney(invoice.taxAmount, business.currency), 193, y, { align: 'right' });
    y += 6;
  }

  doc.setTextColor(17, 28, 24);
  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Total', 152, y, { align: 'right' });
  doc.text(pdfMoney(invoice.total, business.currency), 193, y, { align: 'right' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(21, 128, 61);
  doc.text('Amount Paid', 152, y, { align: 'right' });
  doc.text(pdfMoney(invoice.amountPaid, business.currency), 193, y, { align: 'right' });
  y += 8;

  doc.setFillColor(15, 31, 27);
  doc.rect(118, y - 5, 78, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('BALANCE DUE', 124, y + 1.5);
  doc.text(pdfMoney(invoice.balanceDue, business.currency), 193, y + 1.5, { align: 'right' });

  const instructions =
    invoice.paymentInstructions ||
    [
      business.bankName ? `Bank: ${business.bankName}` : '',
      business.accountName ? `Account Name: ${business.accountName}` : '',
      business.accountNumber ? `Account Number: ${business.accountNumber}` : '',
      business.paymentInstructions || '',
    ]
      .filter(Boolean)
      .join('\n');

  if (instructions) {
    y += 18;
    doc.setTextColor(17, 28, 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Payment Instructions (Direct to Business)', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(82, 96, 91);
    const lines = doc.splitTextToSize(instructions, 180);
    doc.text(lines, 14, y + 6);
  }

  doc.setTextColor(120, 130, 125);
  doc.setFontSize(8);
  doc.text(`Generated with ServiceFlow Africa · Pay directly to ${business.name}`, 105, 286, { align: 'center' });
  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export function downloadReceiptPdf(payment: CustomerPayment, business: Business): void {
  const doc = new jsPDF();
  drawHeader(
    doc,
    business,
    'RECEIPT',
    `RCT-${payment.invoiceNumber}`,
    payment.recordedType === 'verified_gateway' ? 'VERIFIED' : 'RECORDED'
  );

  doc.setTextColor(17, 28, 24);
  doc.setFontSize(10);
  let y = 52;
  const rows: [string, string][] = [
    ['Received From', payment.customerName],
    ['Invoice Reference', payment.invoiceNumber],
    ['Payment Date', formatDate(payment.paidAt)],
    ['Payment Method', payment.method],
    ['Transaction Ref', payment.reference || 'Manual entry'],
    ['Verification Type', payment.recordedType === 'verified_gateway' ? 'Gateway Verified' : 'Manually Recorded by Business'],
    ['Notes', payment.notes || '—'],
  ];

  rows.forEach(([label, val]) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(82, 96, 91);
    doc.text(label, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(17, 28, 24);
    doc.text(val, 75, y);
    y += 10;
    doc.setDrawColor(226, 231, 228);
    doc.line(14, y - 4, 196, y - 4);
  });

  y += 10;
  doc.setFillColor(236, 253, 245);
  doc.rect(14, y - 6, 182, 16, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(4, 120, 87);
  doc.text('AMOUNT RECEIVED', 20, y + 4);
  doc.text(pdfMoney(payment.amount, payment.currency), 190, y + 4, { align: 'right' });

  doc.setTextColor(120, 130, 125);
  doc.setFontSize(8);
  doc.text(`Official Payment Receipt · ${business.name} · ServiceFlow Africa`, 105, 286, { align: 'center' });
  doc.save(`Receipt-${payment.invoiceNumber}.pdf`);
}

export function downloadSubscriptionReceiptPdf(
  sub: import('../types/models').SubscriptionRecord,
  businessName: string,
  userEmail: string
): void {
  const doc = new jsPDF();
  doc.setFillColor(15, 31, 27);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('ServiceFlow Africa', 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('SaaS Subscription Payment Receipt', 14, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('RECEIPT', 196, 15, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(167, 243, 208);
  doc.text(sub.verifiedByServer ? 'SERVER VERIFIED' : sub.status.toUpperCase(), 196, 23, { align: 'right' });

  let y = 52;
  const rows: [string, string][] = [
    ['Business Workspace', businessName],
    ['Billing Account', userEmail],
    ['Plan Purchased', sub.planId.toUpperCase()],
    ['Access Duration', `${sub.periodDays} days`],
    ['Transaction Reference', sub.reference],
    ['Payment Gateway', 'Paystack (NGN)'],
    ['Verification Status', sub.verifiedByServer ? 'Verified directly via Paystack API' : `Status: ${sub.status} (Pending/Unverified)`],
    ['Date', formatDate(sub.createdAt)],
  ];

  rows.forEach(([label, val]) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(82, 96, 91);
    doc.text(label, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(17, 28, 24);
    doc.text(val, 78, y);
    y += 10;
    doc.setDrawColor(226, 231, 228);
    doc.line(14, y - 4, 196, y - 4);
  });

  y += 10;
  doc.setFillColor(236, 253, 245);
  doc.rect(14, y - 6, 182, 16, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(4, 120, 87);
  doc.text('AMOUNT', 20, y + 4);
  doc.text(pdfMoney(sub.amountNgn, 'NGN'), 190, y + 4, { align: 'right' });

  doc.setTextColor(120, 130, 125);
  doc.setFontSize(8);
  doc.text('ServiceFlow Africa · Automated Self-Service Billing Record', 105, 286, { align: 'center' });
  doc.save(`ServiceFlow-Receipt-${sub.reference}.pdf`);
}
