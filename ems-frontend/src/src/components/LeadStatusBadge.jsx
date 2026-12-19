import React from 'react';

export const normalizeStatus = (status) => {
  if (!status) return 'New Lead';
  const s = String(status).trim().toLowerCase();
  if (s.includes('deliver')) return 'Delivered';
  if (s.includes('direct')) return 'Direct Visit';
  if (s.includes('order confirm') || s.includes('confirm') || s.includes('convert')) return 'Converted';
  if (s.includes('not attend') || s.includes('unattend') || s.includes('no answer')) return 'Call Not Attended';
  if (s.includes('not') || s.includes('lost') || s.includes('drop')) return 'Not Interested';
  if (s.includes('interest') || s.includes('intrest')) return 'Interested';
  if (s.includes('contact')) return 'Contacted';
  if (s.includes('follow') || s.includes('pending')) return 'Follow-up Required';
  if (s.includes('new')) return 'New Lead';
  return status;
};

export const STATUS_CONFIG = {
  'New Lead': {
    label: '🆕 New Lead',
    classes: 'badge-info'
  },
  'Direct Visit': {
    label: '🏢 Direct Visit',
    classes: 'bg-purple-100 text-purple-900 border border-purple-300 font-bold text-xs px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-2xs'
  },
  'Contacted': {
    label: 'Contacted',
    classes: 'badge-indigo'
  },
  'Call Not Attended': {
    label: '📵 Call Not Attended',
    classes: 'bg-slate-100 text-slate-800 border border-slate-300 font-semibold text-xs px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5'
  },
  'Interested': {
    label: '⭐ Interested',
    classes: 'badge-warning'
  },
  'Follow-up Required': {
    label: '🔔 Follow-up Required',
    classes: 'bg-orange-100 text-orange-900 border border-orange-300 font-bold text-xs px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-2xs'
  },
  'Converted': {
    label: '✅ Converted',
    classes: 'badge-success'
  },
  'Delivered': {
    label: '🚚 Delivered',
    classes: 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-black text-xs px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-2xs'
  },
  'Not Interested': {
    label: '❌ Not Interested',
    classes: 'badge-neutral'
  }
};

const LeadStatusBadge = ({ status }) => {
  const normKey = normalizeStatus(status);
  const config = STATUS_CONFIG[normKey] || {
    label: status || 'Pending',
    classes: 'badge-neutral'
  };

  return (
    <span className={`${config.classes} !text-xs !px-2.5 !py-0.5 whitespace-nowrap shrink-0`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
      <span>{config.label}</span>
    </span>
  );
};

export default LeadStatusBadge;
