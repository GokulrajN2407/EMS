import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Copy, Check, Download, Send } from 'lucide-react';

const PAYMENT_QRS = [
  {
    id: 'tsmg-cub',
    title: 'TSMG Services Pvt Ltd',
    bank: 'City Union Bank (CUB)',
    upiId: 'EZE0422909@CUB',
    image: '/qr-tsmg-cub.jpg',
    downloadName: 'TSMG-Services-CUB-QR.jpg',
    topBorder: 'border-slate-200',
    dotColor: 'bg-blue-600',
    bankColor: 'text-slate-500',
    btnColor: 'bg-slate-900 hover:bg-slate-800'
  },
  {
    id: 'smgroups-gpay',
    title: 'The SM Groups - Salem',
    bank: 'Google Pay · Axis Bank',
    upiId: 'gpay-12194446956@okbizaxis',
    image: '/qr-smgroups-gpay.jpg',
    downloadName: 'The-SM-Groups-GPay-QR.jpg',
    topBorder: 'border-slate-200',
    dotColor: 'bg-emerald-600',
    bankColor: 'text-slate-500',
    btnColor: 'bg-slate-900 hover:bg-slate-800'
  }
];

const PaymentQrModal = ({ isOpen, onClose }) => {
  const [copiedId, setCopiedId] = useState(null);

  if (!isOpen) return null;

  const handleCopyUpi = (qr) => {
    navigator.clipboard.writeText(qr.upiId);
    setCopiedId(qr.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleWhatsAppShare = (qr) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://ems.thesmgroups.com';
    const qrUrl = `${origin}${qr.image}`;
    const text = `Payment Details — *${qr.title}* (${qr.bank})\nUPI ID: *${qr.upiId}*\nScan & Pay QR: ${qrUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-xl border border-slate-300 shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Payment QR Codes</h3>
            <p className="text-xs text-slate-500">Select an account to download or share on WhatsApp</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-column clean grid */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/50">
          {PAYMENT_QRS.map((qr) => (
            <div
              key={qr.id}
              className={`bg-white rounded-xl border border-slate-200 ${qr.topBorder} p-4 flex flex-col justify-between shadow-sm`}
            >
              <div>
                <div className="pb-2.5 mb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${qr.dotColor}`} />
                    <div className="text-sm font-bold text-slate-900">{qr.title}</div>
                  </div>
                  <div className={`text-xs font-medium mt-0.5 pl-4.5 ${qr.bankColor}`}>{qr.bank}</div>
                </div>

                <div className="bg-slate-50 rounded-lg border border-slate-200 p-2 flex items-center justify-center">
                  <img
                    src={qr.image}
                    alt={`${qr.title} QR Code`}
                    className="w-full max-h-64 object-contain rounded"
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border border-slate-200 rounded-lg px-3 py-2 bg-white">
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">UPI ID</div>
                    <div className="text-[11px] font-mono font-semibold text-slate-900 break-all">{qr.upiId}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyUpi(qr)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedId === qr.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === qr.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <a
                  href={qr.image}
                  download={qr.downloadName}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleWhatsAppShare(qr)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg ${qr.btnColor} text-white text-xs font-semibold transition-colors cursor-pointer`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PaymentQrModal;
