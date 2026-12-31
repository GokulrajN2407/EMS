import React, { useContext, useEffect, useState } from 'react';
import { Megaphone, Calendar, ShieldCheck, Users, CheckCircle2, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';

const ANNOUNCEMENT_ID = 'coi_b2_sankarganesh_head_2027_01_01';

const COI_MEMBER_IDS = new Set([
  'TSMG003',
  'TSMG004',
  'TSMG012',
  'TSMG016',
  'TSMG024',
  'TSMG031',
  'TSMG032',
  'TSMG033'
]);

const TeamAnnouncementPopup = () => {
  const { user } = useContext(AuthContext);
  const [visible, setVisible] = useState(false);

  const empId = String(user?.employeeId || user?.staffId || '').trim().toUpperCase();
  const userName = String(user?.name || '').trim().toLowerCase();
  const userDept = String(user?.department || '').trim().toLowerCase();
  const userKey = String(user?._id || user?.id || empId || userName || '').trim();

  const isSankarganesh = empId === 'TSMG001' || userName.includes('sankarganesh');
  const isCoiMember =
    COI_MEMBER_IDS.has(empId) ||
    userDept.includes('coi') ||
    userDept.includes('center of information');

  const isEligible = Boolean(user && userKey && (isCoiMember || isSankarganesh));
  const storageKey = `ems_announcement_seen_${ANNOUNCEMENT_ID}_${userKey}`;

  useEffect(() => {
    if (!isEligible) {
      setVisible(false);
      return;
    }
    try {
      const seen = localStorage.getItem(storageKey);
      if (!seen) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, [isEligible, storageKey]);

  const handleAcknowledge = () => {
    try {
      localStorage.setItem(storageKey, new Date().toISOString());
    } catch {
      // ignore storage errors
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <Calendar className="w-3 h-3" />
                Effective from January 1, 2027
              </span>
              <h3 className="text-base font-bold leading-snug">
                Team Update Announcement
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAcknowledge}
            aria-label="Close announcement"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            Effective <strong>January 1, 2027</strong>,{' '}
            <strong className="text-slate-900">Sankarganesh Rathinavel</strong>{' '}
            (<span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">TSMG001</span>)
            will lead the{' '}
            <strong className="text-slate-900">
              Placement, Internship &amp; Hackathon Team (COI Branch 2)
            </strong>{' '}
            as <strong>Team Head</strong>.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Users className="w-3.5 h-3.5 text-slate-600" />
              COI Branch 2 Structure (From Jan 1, 2027)
            </div>
            <div className="flex items-center justify-between gap-2 text-xs bg-white px-3 py-2 rounded-lg border border-slate-200">
              <span className="inline-flex items-center gap-1.5 font-bold text-red-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                Team Head
              </span>
              <span className="font-bold text-slate-900">Sankarganesh Rathinavel (TSMG001)</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs bg-white px-3 py-2 rounded-lg border border-slate-200">
              <span className="font-semibold text-emerald-700">Team Leader</span>
              <span className="font-semibold text-slate-900">Gayathri.P (TSMG031)</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs bg-white px-3 py-2 rounded-lg border border-slate-200">
              <span className="font-semibold text-slate-600">Team Member</span>
              <span className="font-semibold text-slate-900">BAALASURIYAA T.R.S (TSMG033)</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAcknowledge}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold transition cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

export default TeamAnnouncementPopup;
