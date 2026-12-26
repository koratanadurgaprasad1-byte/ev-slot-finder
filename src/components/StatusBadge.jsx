import React from 'react';

const STYLES = {
  available: 'bg-volt-50 text-volt-700 border-volt-200',
  occupied: 'bg-amber-50 text-amber-700 border-amber-200',
  maintenance: 'bg-rose-50 text-rose-700 border-rose-200',
  confirmed: 'bg-volt-50 text-volt-700 border-volt-200',
  pending_payment: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-charcoal-100 text-charcoal-700 border-charcoal-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  success: 'bg-volt-50 text-volt-700 border-volt-200',
  refunded: 'bg-sky-50 text-sky-700 border-sky-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
};

const LABELS = {
  available: 'Available',
  occupied: 'Occupied',
  maintenance: 'Out of Service',
  confirmed: 'Confirmed',
  pending_payment: 'Payment Pending',
  completed: 'Completed',
  cancelled: 'Cancelled',
  success: 'Paid',
  refunded: 'Refunded',
  failed: 'Failed',
};

const DOTS = {
  available: 'bg-volt-500',
  occupied: 'bg-amber-500',
  maintenance: 'bg-rose-500',
  confirmed: 'bg-volt-500',
  pending_payment: 'bg-amber-500',
  completed: 'bg-charcoal-400',
  cancelled: 'bg-rose-500',
  success: 'bg-volt-500',
  refunded: 'bg-sky-500',
  failed: 'bg-rose-500',
};

export function StatusBadge({ status, label, className = '' }) {
  const style = STYLES[status] || 'bg-charcoal-100 text-charcoal-700 border-charcoal-200';
  const dot = DOTS[status] || 'bg-charcoal-400';
  const text = label || LABELS[status] || status;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {text}
    </span>
  );
}
