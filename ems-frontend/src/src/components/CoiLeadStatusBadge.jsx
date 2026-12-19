import React from 'react';
import { 
  Sparkles, 
  PhoneCall, 
  Calendar, 
  Video, 
  CheckCircle, 
  DollarSign, 
  Award, 
  Clock, 
  XCircle,
  FileCheck2
} from 'lucide-react';

const STATUS_CONFIGS = {
  'New Inquiry / Profile': {
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    dot: 'bg-blue-500',
    icon: Sparkles
  },
  'Screening / First Talk': {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    dot: 'bg-indigo-500',
    icon: PhoneCall
  },
  'Interview Scheduled': {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
    icon: Calendar
  },
  'Demo Session': {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200',
    dot: 'bg-purple-500',
    icon: Video
  },
  'Shortlisted': {
    bg: 'bg-cyan-50',
    text: 'text-cyan-800',
    border: 'border-cyan-200',
    dot: 'bg-cyan-500',
    icon: CheckCircle
  },
  'Salary Negotiation': {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
    dot: 'bg-orange-500',
    icon: DollarSign
  },
  'Hired / Selected': {
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-300',
    dot: 'bg-emerald-600',
    icon: Award
  },
  'Completed / Handled': {
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    dot: 'bg-teal-600',
    icon: FileCheck2
  },
  'On Hold': {
    bg: 'bg-yellow-50',
    text: 'text-yellow-800',
    border: 'border-yellow-200',
    dot: 'bg-yellow-500',
    icon: Clock
  },
  'Not Interested / Rejected': {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
    icon: XCircle
  }
};

const DEFAULT_CONFIG = {
  bg: 'bg-slate-100',
  text: 'text-slate-700',
  border: 'border-slate-200',
  dot: 'bg-slate-400',
  icon: Sparkles
};

const CoiLeadStatusBadge = ({ status, size = 'md', showIcon = true }) => {
  const config = STATUS_CONFIGS[status] || DEFAULT_CONFIG;
  const Icon = config.icon;

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5',
    lg: 'text-sm px-3 py-1.5 gap-2'
  }[size] || 'text-xs px-2.5 py-1 gap-1.5';

  const iconSizes = {
    sm: 'w-2.5 h-2.5',
    md: 'w-3 h-3',
    lg: 'w-4 h-4'
  }[size] || 'w-3 h-3';

  return (
    <span
      className={`inline-flex items-center font-bold rounded-full border shadow-2xs whitespace-nowrap ${config.bg} ${config.text} ${config.border} ${sizeStyles}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dot}`} />
      {showIcon && <Icon className={`${iconSizes} shrink-0`} />}
      <span>{status || 'Unknown'}</span>
    </span>
  );
};

export default CoiLeadStatusBadge;
