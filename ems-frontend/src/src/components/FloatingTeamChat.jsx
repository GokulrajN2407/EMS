import React, { useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageSquare, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import TeamChatPanel from './TeamChatPanel';

const FloatingTeamChat = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(0);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const loadUnread = () => {
      API.get('/chat/summary', { headers: { 'x-skip-cache': 'true' } })
        .then((res) => {
          if (active) setUnreadTotal(Number(res.data?.totalUnread || 0));
        })
        .catch(() => {});
    };
    loadUnread();
    const t = setInterval(loadUnread, 8000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [user, open]);

  if (!user) return null;
  // Hide floating bubble when already on the full-page Team Chat screen
  if (location.pathname.includes('/chat')) return null;

  return (
    <>
      {open && (
        <div className="fixed bottom-[254px] md:bottom-[208px] right-4 md:right-6 z-[70] w-[92vw] sm:w-[390px] h-[500px] max-h-[68vh] rounded-2xl border border-slate-200 shadow-2xl overflow-hidden bg-white">
          <TeamChatPanel compact onClose={() => setOpen(false)} />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={open ? 'Close Team Chat' : 'Open Team Chat (Everyone / Team / Person)'}
        aria-label="Open Team Chat"
        className="fixed bottom-[198px] md:bottom-[152px] right-4 md:right-6 z-[70] w-12 h-12 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-lg border-2 border-white flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
      >
        {open ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
        {!open && unreadTotal > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold border-2 border-white flex items-center justify-center shadow-sm tabular-nums">
            {unreadTotal > 99 ? '99+' : unreadTotal}
          </span>
        )}
      </button>
    </>
  );
};

export default FloatingTeamChat;
