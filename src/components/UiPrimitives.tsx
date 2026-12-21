import React from 'react';
import { X, Lock } from 'lucide-react';

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0f1f1b]/55 backdrop-blur-[2px] p-0 sm:p-4 no-print"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} max-h-[92vh] bg-white rounded-t-2xl sm:rounded-xl border border-[#dfe5e2] flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#dfe5e2] shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#111c18] leading-tight">{title}</h2>
            {subtitle && <p className="text-xs text-[#52605b] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-2 text-[#52605b] hover:text-[#111c18] hover:bg-[#f7f9f8] rounded-lg cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
}

export function FieldLabel({ htmlFor, label, required }: { htmlFor?: string; label: string; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-semibold text-[#111c18] mb-1.5">
      {label} {required && <span className="text-red-600">*</span>}
    </label>
  );
}

export const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-white text-[#111c18] border border-[#cfd7d3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#047857]/25 focus:border-[#047857] transition-colors placeholder:text-[#7c8a85]';

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#047857] hover:bg-[#065f46] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0';

export const btnSecondary =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#111c18] bg-white hover:bg-[#f7f9f8] border border-[#cfd7d3] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0';

export const btnDanger =
  'inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0';

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-xl px-6 py-12 text-center">
      <h3 className="text-base font-bold text-[#111c18]">{title}</h3>
      <p className="text-sm text-[#52605b] mt-1.5 max-w-md mx-auto leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className={`${btnPrimary} mt-5`}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function PlanGateNotice({
  featureName,
  requiredPlan,
  onUpgrade,
}: {
  featureName: string;
  requiredPlan: string;
  onUpgrade: () => void;
}) {
  return (
    <div className="bg-white border border-[#dfe5e2] rounded-xl p-8 text-center max-w-xl mx-auto my-8">
      <div className="mx-auto w-11 h-11 rounded-lg bg-[#ecfdf5] flex items-center justify-center mb-4">
        <Lock className="w-5 h-5 text-[#047857]" />
      </div>
      <h3 className="text-lg font-bold text-[#111c18]">{featureName} requires {requiredPlan}</h3>
      <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
        Your current workspace plan does not include this module yet. Upgrade securely via Paystack to unlock it immediately after verified payment.
      </p>
      <button type="button" onClick={onUpgrade} className={`${btnPrimary} mt-5`}>
        View Plans & Upgrade
      </button>
    </div>
  );
}

export function StatusText({ label, tone }: { label: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }) {
  const color =
    tone === 'good'
      ? 'text-[#15803d]'
      : tone === 'warn'
        ? 'text-[#b45309]'
        : tone === 'bad'
          ? 'text-[#b91c1c]'
          : 'text-[#52605b]';
  return <span className={`text-xs font-semibold capitalize ${color}`}>{label}</span>;
}
