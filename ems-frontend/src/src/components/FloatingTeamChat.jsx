import React, { useContext, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageSquare, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import TeamChatPanel from './TeamChatPanel';

const FloatingTeamChat = () => {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const [open, setOpen] = useState(false);

  if (!user) return null;
  // Hide floating bubble when already on the full-page Team Chat screen
  if (location.pathname.includes('/chat')) return null;

  return (
    <>
      {open && (
        <div className="fixed bottom-36 md:bottom-20 right-4 md:right-20 z-[70] w-[92vw] sm:w-[390px] h-[520px] max-h-[72vh] rounded-2xl border border-slate-200 shadow-2xl overflow-hidden bg-white">
          <TeamChatPanel compact onClose={() => setOpen(false)} />
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={open ? 'Close Team Chat' : 'Open Team Chat (Everyone / Team / Person)'}
        aria-label="Open Team Chat"
        className="fixed bottom-20 md:bottom-5 right-[76px] z-[70] w-12 h-12 rounded-full bg-slate-900 hover:bg-[#DC2C2B] text-white shadow-lg border-2 border-white flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
      >
        {open ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
      </button>
    </>
  );
};

export default FloatingTeamChat;
