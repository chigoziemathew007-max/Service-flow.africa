import { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { Download } from 'lucide-react';
import { formatDate, formatMoney } from '../../lib/format';
import { downloadReceiptPdf } from '../../lib/pdf';
import { useApp } from '../../contexts/AppContext';
import type { Business, BusinessMember, Customer, CustomerPayment, Invoice, Job } from '../../types/models';
import { EmptyState, PlanGateNotice, StatusText } from '../UiPrimitives';

type PeriodFilter = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface Props {
  mode: 'finance' | 'analytics';
  business: Business;
  customers: Customer[];
  invoices: Invoice[];
  jobs: Job[];
  payments: CustomerPayment[];
  members: BusinessMember[];
}

export function FinanceAnalyticsModule({ mode, business, customers, invoices, jobs, payments, members }: Props) {
  const { effectivePlan, notify, navigate } = useApp();
  const [period, setPeriod] = useState<PeriodFilter>('monthly');

  const now = Date.now();
  const filteredPayments = useMemo(() => {
    const windowMs =
      period === 'daily'
        ? 86400_000
        : period === 'weekly'
          ? 7 * 86400_000
          : period === 'monthly'
            ? 30 * 86400_000
            : 365 * 86400_000;
    return payments.filter((p) => {
      const t = new Date(p.paidAt || p.createdAt).getTime();
      return Number.isNaN(t) ? true : now - t <= windowMs;
    });
  }, [payments, period, now]);

  const totalRecorded = filteredPayments.reduce((s, p) => s + p.amount, 0);
  const verifiedTotal = filteredPayments
    .filter((p) => p.recordedType === 'verified_gateway')
    .reduce((s, p) => s + p.amount, 0);
  const manualTotal = filteredPayments
    .filter((p) => p.recordedType === 'manual_recorded')
    .reduce((s, p) => s + p.amount, 0);
  const outstandingTotal = invoices
    .filter((i) => i.status !== 'cancelled')
    .reduce((s, i) => s + Math.max(0, i.balanceDue), 0);
  const completedJobsCount = jobs.filter((j) => j.status === 'Completed').length;
  const pendingJobsCount = jobs.filter((j) => j.status === 'Pending' || j.status === 'Scheduled' || j.status === 'In Progress').length;

  // Revenue trend grouped by short date (real payment records only)
  const revenueSeries = useMemo(() => {
    const map = new Map<string, number>();
    filteredPayments.forEach((p) => {
      const label = (p.paidAt || p.createdAt).slice(0, 10);
      map.set(label, (map.get(label) || 0) + p.amount);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({ date: date.slice(5), amount }));
  }, [filteredPayments]);

  // Best-performing services from real invoices
  const topServices = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; count: number }>();
    invoices.forEach((inv) => {
      if (inv.status === 'cancelled') return;
      inv.items.forEach((it) => {
        const key = it.description.trim() || 'Service';
        const cur = map.get(key) || { name: key, revenue: 0, count: 0 };
        cur.revenue += it.total;
        cur.count += it.quantity;
        map.set(key, cur);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [invoices]);

  // Employee workload from real jobs
  const workload = useMemo(() => {
    return members.map((m) => {
      const assigned = jobs.filter((j) => j.assigneeId === m.id);
      const completed = assigned.filter((j) => j.status === 'Completed').length;
      return { name: m.name, role: m.role, total: assigned.length, completed, open: assigned.length - completed };
    });
  }, [members, jobs]);

  if (mode === 'analytics' && !effectivePlan.limits.analytics) {
    return (
      <PlanGateNotice
        featureName="Business Analytics & Reports"
        requiredPlan="Professional"
        onUpgrade={() => navigate('/dashboard?tab=billing')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0f1f1b]">
            {mode === 'finance' ? 'Payments & Revenue' : 'Business Analytics'}
          </h2>
          <p className="text-xs text-[#52605b] mt-0.5">
            Calculated exclusively from your real workspace records in {business.currency}.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#edf2ef] rounded-lg self-start">
          {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer whitespace-nowrap ${
                period === p ? 'bg-white text-[#0f1f1b] shadow-sm' : 'text-[#52605b]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* KPI summary row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
          <p className="text-xs text-[#52605b]">Amount Received ({period})</p>
          <p className="font-mono text-xl font-bold text-[#0f1f1b] mt-1">{formatMoney(totalRecorded, business.currency)}</p>
          <p className="text-xs text-[#7c8a85] mt-1">
            Verified: {formatMoney(verifiedTotal, business.currency)} · Manual: {formatMoney(manualTotal, business.currency)}
          </p>
        </div>
        <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
          <p className="text-xs text-[#52605b]">Outstanding Invoices</p>
          <p className="font-mono text-xl font-bold text-[#b45309] mt-1">{formatMoney(outstandingTotal, business.currency)}</p>
          <p className="text-xs text-[#7c8a85] mt-1">
            {invoices.filter((i) => i.balanceDue > 0 && i.status !== 'cancelled').length} unpaid / partial
          </p>
        </div>
        <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
          <p className="text-xs text-[#52605b]">Completed Jobs</p>
          <p className="font-mono text-xl font-bold text-[#15803d] mt-1">{completedJobsCount}</p>
          <p className="text-xs text-[#7c8a85] mt-1">{pendingJobsCount} active or pending</p>
        </div>
        <div className="bg-white border border-[#dfe5e2] rounded-xl p-4">
          <p className="text-xs text-[#52605b]">Total Customers</p>
          <p className="font-mono text-xl font-bold text-[#0f1f1b] mt-1">{customers.length}</p>
          <p className="text-xs text-[#7c8a85] mt-1">{jobs.length} total job records</p>
        </div>
      </div>

      {/* Revenue chart */}
      <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
        <h3 className="text-sm font-bold text-[#0f1f1b] mb-4">Recorded Revenue Trend ({period})</h3>
        {revenueSeries.length === 0 ? (
          <p className="text-sm text-[#52605b] py-10 text-center">
            No payments recorded in this period yet. Record an invoice payment to see live trends here.
          </p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#edf2ef" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#52605b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52605b' }} />
                <Tooltip
                  formatter={(val: unknown) => [formatMoney(Number(val || 0), business.currency), 'Revenue']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #dfe5e2', fontSize: 12 }}
                />
                <Bar dataKey="amount" fill="#047857" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {mode === 'analytics' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
            <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Best-Performing Services</h3>
            {topServices.length === 0 ? (
              <p className="text-xs text-[#52605b]">Create invoices to rank your highest-revenue services.</p>
            ) : (
              <div className="divide-y divide-[#edf2ef] text-sm tabular-nums">
                {topServices.map((s) => (
                  <div key={s.name} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="truncate font-medium">{s.name}</span>
                    <span className="font-mono text-xs font-semibold text-[#047857] shrink-0">
                      {formatMoney(s.revenue, business.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
            <h3 className="text-sm font-bold text-[#0f1f1b] mb-3">Employee Workload</h3>
            {workload.length === 0 ? (
              <p className="text-xs text-[#52605b]">Add team members to monitor job assignments.</p>
            ) : (
              <div className="divide-y divide-[#edf2ef] text-sm tabular-nums">
                {workload.map((w) => (
                  <div key={w.name} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{w.name}</p>
                      <p className="text-xs text-[#52605b]">{w.role}</p>
                    </div>
                    <span className="text-xs text-[#52605b] font-mono">
                      {w.completed} done · {w.open} open
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Payments Ledger Table */
        filteredPayments.length === 0 ? (
          <EmptyState
            title="No customer payments recorded"
            description="When you record a deposit or full transfer against an invoice, it will appear here with verification status and a downloadable receipt."
          />
        ) : (
          <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2] text-xs font-semibold text-[#52605b]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Source Type</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf2ef] tabular-nums">
                  {filteredPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 text-xs text-[#52605b] whitespace-nowrap">{formatDate(p.paidAt)}</td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold">{p.invoiceNumber}</td>
                      <td className="py-3 px-4 font-medium">{p.customerName}</td>
                      <td className="py-3 px-4 text-xs text-[#52605b]">{p.method}</td>
                      <td className="py-3 px-4">
                        <StatusText
                          label={p.recordedType === 'verified_gateway' ? 'Verified Gateway' : 'Manual Record'}
                          tone={p.recordedType === 'verified_gateway' ? 'good' : 'neutral'}
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-bold text-[#15803d]">
                        {formatMoney(p.amount, p.currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            downloadReceiptPdf(p, business);
                            notify('Receipt PDF downloaded.', 'success');
                          }}
                          className="p-1.5 text-[#52605b] hover:text-[#0f1f1b] hover:bg-[#edf2ef] rounded cursor-pointer"
                          title="Download receipt"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}
    </div>
  );
}
