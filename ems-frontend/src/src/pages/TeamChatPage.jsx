import React, { useContext, useEffect, useRef, useState, useCallback } from 'react';
import { MessageSquare, Send, Trash2, Loader2, Users } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';

const formatTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

const formatDateLabel = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getInitials = (name = '') => {
  const parts = String(name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return parts[0]?.[0]?.toUpperCase() || 'U';
};

const TeamChatPage = () => {
  const { user } = useContext(AuthContext);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const bottomRef = useRef(null);
  const scrollRef = useRef(null);
  const lastTimestampRef = useRef('');

  const userId = String(user?._id || user?.id || '');
  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';

  const scrollToBottom = (smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  };

  const isNearBottom = () => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  };

  const loadInitial = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get('/chat', { headers: { 'x-skip-cache': 'true' } });
      const list = Array.isArray(res.data?.messages) ? res.data.messages : [];
      setMessages(list);
      if (list.length > 0) {
        lastTimestampRef.current = list[list.length - 1].createdAt;
      }
      setTimeout(() => scrollToBottom(false), 60);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Could not load chat messages.');
    } finally {
      setLoading(false);
    }
  }, []);

  const pollNewMessages = useCallback(async () => {
    try {
      const after = lastTimestampRef.current;
      const url = after ? `/chat?after=${encodeURIComponent(after)}` : '/chat';
      const res = await API.get(url, { headers: { 'x-skip-cache': 'true' } });
      const incoming = Array.isArray(res.data?.messages) ? res.data.messages : [];
      if (incoming.length === 0) return;

      const shouldScroll = isNearBottom();
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m._id));
        const merged = [...prev];
        incoming.forEach((m) => {
          if (!seen.has(m._id)) merged.push(m);
        });
        return merged;
      });
      lastTimestampRef.current = incoming[incoming.length - 1].createdAt;
      if (shouldScroll) {
        setTimeout(() => scrollToBottom(true), 40);
      }
    } catch {
      // silent poll error
    }
  }, []);

  useEffect(() => {
    loadInitial();
    const timer = setInterval(pollNewMessages, 4000);
    return () => clearInterval(timer);
  }, [loadInitial, pollNewMessages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;

    setSending(true);
    setErrorMsg('');
    try {
      const res = await API.post('/chat', { text: clean });
      const newMsg = res.data?.message;
      if (newMsg?._id) {
        setMessages((prev) => (prev.some((m) => m._id === newMsg._id) ? prev : [...prev, newMsg]));
        lastTimestampRef.current = newMsg.createdAt;
      }
      setText('');
      setTimeout(() => scrollToBottom(true), 40);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this message for everyone?')) return;
    try {
      await API.delete(`/chat/${id}`);
      setMessages((prev) => prev.filter((m) => m._id !== id));
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to delete message.');
    }
  };

  // Group messages by date label
  let lastDateLabel = '';

  return (
    <div className="flex flex-col h-[calc(100vh-110px)] md:h-[calc(100vh-56px)] bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5 text-[#DC2C2B]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-slate-900 truncate">SM Groups Team Chat</h1>
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
              Common group chat — visible to all staff & admin
            </p>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shrink-0">
          <Users className="w-3.5 h-3.5 text-slate-500" />
          Everyone
        </span>
      </div>

      {/* Error Bar */}
      {errorMsg && (
        <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-semibold text-rose-700 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-slate-50/40">
        {loading ? (
          <div className="h-full flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
              <MessageSquare className="w-6 h-6 text-slate-400" />
            </div>
            <p className="text-sm font-bold text-slate-700">No messages yet</p>
            <p className="text-xs text-slate-500 mt-1">Send the first message to start the team conversation.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = String(msg.senderId) === userId;
            const dateLabel = formatDateLabel(msg.createdAt);
            const showDateDivider = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;
            const canDelete = isMine || isAdmin;

            return (
              <React.Fragment key={msg._id}>
                {showDateDivider && (
                  <div className="flex items-center justify-center my-2">
                    <span className="px-3 py-0.5 rounded-full bg-slate-200/80 text-slate-600 text-[11px] font-semibold">
                      {dateLabel}
                    </span>
                  </div>
                )}

                <div className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                  {!isMine && (
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        msg.senderRole === 'admin'
                          ? 'bg-[#DC2C2B] text-white'
                          : 'bg-slate-800 text-white'
                      }`}
                      title={msg.senderName}
                    >
                      {getInitials(msg.senderName)}
                    </div>
                  )}

                  <div className={`max-w-[78%] sm:max-w-[65%] ${isMine ? 'items-end' : 'items-start'} flex flex-col`}>
                    {!isMine && (
                      <div className="flex items-center gap-1.5 mb-0.5 px-1">
                        <span className="text-[11px] font-bold text-slate-800">{msg.senderName}</span>
                        {(msg.senderDepartment || msg.senderRole === 'admin') && (
                          <span className="text-[10px] font-semibold text-slate-500 bg-slate-200/70 px-1.5 py-0.2 rounded">
                            {msg.senderRole === 'admin' ? 'Admin' : msg.senderDepartment}
                          </span>
                        )}
                      </div>
                    )}

                    <div className={`flex items-center gap-1.5 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div
                        className={`px-3.5 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words leading-relaxed ${
                          isMine
                            ? 'bg-slate-900 text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(msg._id)}
                          title="Delete message"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <span className="text-[10px] text-slate-400 mt-0.5 px-1">
                      {formatTime(msg.createdAt)}
                    </span>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2.5 px-3.5 sm:px-5 py-3 border-t border-slate-200 bg-white shrink-0"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message for everyone..."
          maxLength={2000}
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 focus:bg-white focus:border-slate-400 text-sm text-slate-900 outline-none transition"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#DC2C2B] hover:bg-[#b82221] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-bold transition cursor-pointer shrink-0"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
};

export default TeamChatPage;
