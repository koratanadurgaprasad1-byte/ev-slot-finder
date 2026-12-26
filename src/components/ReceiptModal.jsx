import React from 'react';
import { Printer, CheckCircle2, Zap } from 'lucide-react';
import { Modal } from './Modal.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { formatINR, formatDate, formatDateTime } from '../lib/format.js';

export function ReceiptModal({ open, onClose, receipt }) {
  if (!receipt) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Payment Receipt"
      subtitle={`Receipt ID: ${receipt.receipt_code}`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Header band */}
        <div className="flex items-center justify-between rounded-xl bg-charcoal-900 p-4 text-white">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-extrabold">
              <Zap className="h-4 w-4 fill-volt-400 text-volt-400" />
              VoltSlot India
            </div>
            <p className="mt-0.5 text-[11px] text-charcoal-300">
              Tax Invoice · EV Charging Session
            </p>
          </div>
          <div className="text-right">
            <StatusBadge status={receipt.status} />
            <p className="mt-1 text-[10px] text-charcoal-400">
              {receipt.provider === 'razorpay_sandbox' ? 'Sandbox Mode' : 'Razorpay Verified'}
            </p>
          </div>
        </div>

        {/* Amount highlight */}
        <div className="flex items-center justify-between rounded-xl border border-volt-200 bg-volt-50 px-4 py-3">
          <div className="flex items-center gap-2 text-volt-800">
            <CheckCircle2 className="h-5 w-5 text-volt-600" />
            <div>
              <p className="text-xs font-semibold">Total Paid</p>
              <p className="text-[11px] text-volt-700 uppercase">
                via {receipt.method} · {receipt.provider_ref}
              </p>
            </div>
          </div>
          <span className="tabular-nums text-2xl font-extrabold text-charcoal-900">
            {formatINR(receipt.amount)}
          </span>
        </div>

        {/* Details grid */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-charcoal-200 p-4 text-xs">
          <div>
            <p className="text-charcoal-500">Booking ID</p>
            <p className="mt-0.5 font-bold text-charcoal-900">{receipt.booking_code}</p>
          </div>
          <div>
            <p className="text-charcoal-500">Payment Date</p>
            <p className="mt-0.5 font-semibold text-charcoal-900">
              {formatDateTime(receipt.created_at)}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-charcoal-500">Charging Station</p>
            <p className="mt-0.5 font-bold text-charcoal-900">{receipt.station_name}</p>
            <p className="text-charcoal-500">
              {receipt.station_address}, {receipt.station_city}
            </p>
          </div>
          <div>
            <p className="text-charcoal-500">Bay &amp; Connector</p>
            <p className="mt-0.5 font-semibold text-charcoal-900">
              {receipt.slot_label} · {receipt.connector_type}
            </p>
          </div>
          <div>
            <p className="text-charcoal-500">Session Window</p>
            <p className="mt-0.5 font-semibold text-charcoal-900">
              {formatDate(receipt.booking_date)} · {receipt.start_time}–{receipt.end_time}
            </p>
          </div>
        </div>

        {/* Breakdown */}
        <div className="space-y-1.5 rounded-xl bg-charcoal-50 p-4 text-xs">
          <div className="flex justify-between text-charcoal-600">
            <span>Estimated Energy ({Number(receipt.estimated_kwh || 0).toFixed(2)} kWh)</span>
            <span className="tabular-nums font-semibold">
              {formatINR(receipt.subtotal ?? receipt.amount / 1.18)}
            </span>
          </div>
          <div className="flex justify-between text-charcoal-600">
            <span>GST (18%)</span>
            <span className="tabular-nums font-semibold">
              {formatINR(receipt.gst_amount ?? receipt.amount - receipt.amount / 1.18)}
            </span>
          </div>
          <div className="flex justify-between border-t border-charcoal-200 pt-2 text-sm font-extrabold text-charcoal-900">
            <span>Total</span>
            <span className="tabular-nums">{formatINR(receipt.amount)}</span>
          </div>
        </div>

        {receipt.provider === 'razorpay_sandbox' && (
          <p className="text-center text-[11px] text-amber-700">
            Demo receipt generated in Razorpay Sandbox mode — no real currency was charged.
          </p>
        )}

        <div className="no-print flex items-center justify-end gap-2 pt-1">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-charcoal-900 px-4 py-2 text-xs font-bold text-white hover:bg-charcoal-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
          <button
            onClick={onClose}
            className="rounded-xl border border-charcoal-200 px-4 py-2 text-xs font-semibold text-charcoal-700 hover:bg-charcoal-50"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
