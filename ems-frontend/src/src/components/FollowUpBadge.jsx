import React from 'react';

export const getFollowUpStatus = (dateInput) => {
  if (!dateInput) return { type: 'none', label: '—', daysDiff: null };

  const target = new Date(dateInput);
  const now = new Date();

  // Strip time for exact date comparison
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffTime = targetDay.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  const formattedDate = target.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      type: 'overdue',
      label: overdueDays === 1 ? 'Overdue (Yesterday)' : `Overdue (${overdueDays}d ago)`,
      fullDate: formattedDate,
      daysDiff: diffDays
    };
  } else if (diffDays === 0) {
    return {
      type: 'today',
      label: 'Today',
      fullDate: formattedDate,
      daysDiff: 0
    };
  } else if (diffDays === 1) {
    return {
      type: 'tomorrow',
      label: `Tomorrow (${formattedDate})`,
      fullDate: formattedDate,
      daysDiff: 1
    };
  } else {
    return {
      type: 'upcoming',
      label: `${formattedDate}`,
      subLabel: `in ${diffDays}d`,
      fullDate: formattedDate,
      daysDiff: diffDays
    };
  }
};

const FollowUpBadge = ({ date, isTerminal = false }) => {
  if (!date || isTerminal) {
    return <span className="text-slate-400 text-xs">—</span>;
  }

  const { type, label, subLabel, fullDate, daysDiff } = getFollowUpStatus(date);

  if (type === 'overdue') {
    return (
      <span className="text-rose-600 font-bold text-xs" title={`Scheduled for ${fullDate}`}>
        {label}
      </span>
    );
  }

  if (type === 'today') {
    return (
      <span className="text-blue-700 font-bold text-xs" title={`Scheduled for today (${fullDate})`}>
        ● Today
      </span>
    );
  }

  if (type === 'tomorrow') {
    return (
      <span className="text-slate-800 font-semibold text-xs" title={`Scheduled for ${fullDate}`}>
        Tomorrow
      </span>
    );
  }

  return (
    <span className="text-slate-800 text-xs font-medium" title={`Scheduled for ${fullDate}`}>
      {fullDate} {subLabel && <span className="text-slate-600 text-[11px]">({subLabel})</span>}
    </span>
  );
};

export default FollowUpBadge;
