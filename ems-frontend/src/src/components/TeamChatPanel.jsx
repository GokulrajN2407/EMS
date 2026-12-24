import React, { useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  MessageSquare,
  Send,
  Trash2,
  Loader2,
  Users,
  Search,
  ArrowLeft,
  X,
  Building2
} from 'lucide-react';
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

const TeamChatPanel = ({ compact = false, onClose }) => {
  const { user } = useContext(AuthContext);
  const [teams, setTeams] = useState([]);
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState('');
  const [activeRoom, setActiveRoom] = useState({
    roomType: 'global',
    target: '',
    name: 'Everyone',
    subtitle: 'Company-wide group chat'
  });
  const [showListOnCompact, setShowListOnCompact] = useState(compact);

  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const bottomRef = useRef(null);
  const scrollRef = useRef(null);
  const lastTimestampRef = useRef('');
  const roomKeyRef = useRef('global:');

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

  // Load teams & people
  useEffect(() => {
    let active = true;
    API.get('/chat/contacts', { headers: { 'x-skip-cache': 'true' } })
      .then((res) => {
        if (!active) return;
        setTeams(Array.isArray(res.data?.teams) ? res.data.teams : []);
        setPeople(Array.isArray(res.data?.people) ? res.data.people : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadRoomMessages = useCallback(async (room) => {
    const currentKey = `${room.roomType}:${room.target}`;
    roomKeyRef.current = currentKey;
    lastTimestampRef.current = '';
    setLoadingMsgs(true);
    setErrorMsg('');

    try {
      const params = new URLSearchParams({ roomType: room.roomType });
      if (room.target) params.set('target', room.target);
      const res = await API.get(`/chat?${params.toString()}`, { headers: { 'x-skip-cache': 'true' } });
      if (roomKeyRef.current !== currentKey) return;
      const list = Array.isArray(res.data?.messages) ? res.data.messages : [];
      setMessages(list);
      if (list.length > 0) {
        lastTimestampRef.current = list[list.length - 1].createdAt;
      }
      setTimeout(() => scrollToBottom(false), 50);
    } catch (err) {
      if (roomKeyRef.current === currentKey) {
        setErrorMsg(err?.response?.data?.message || 'Could not load messages.');
        setMessages([]);
      }
    } finally {
      if (roomKeyRef.current === currentKey) setLoadingMsgs(false);
    }
  }, []);

  const pollRoomMessages = useCallback(async () => {
    const room = activeRoom;
    const currentKey = `${room.roomType}:${room.target}`;
    try {
      const params = new URLSearchParams({ roomType: room.roomType });
      if (room.target) params.set('target', room.target);
      if (lastTimestampRef.current) params.set('after', lastTimestampRef.current);
      const res = await API.get(`/chat?${params.toString()}`, { headers: { 'x-skip-cache': 'true' } });
      if (roomKeyRef.current !== currentKey) return;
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
      if (shouldScroll) setTimeout(() => scrollToBottom(true), 40);
    } catch {
      // silent poll
    }
  }, [activeRoom]);

  useEffect(() => {
    loadRoomMessages(activeRoom);
  }, [activeRoom, loadRoomMessages]);

  useEffect(() => {
    const timer = setInterval(pollRoomMessages, 4000);
    return () => clearInterval(timer);
  }, [pollRoomMessages]);

  const handleSelectRoom = (room) => {
    setActiveRoom(room);
    if (compact) setShowListOnCompact(false);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;

    setSending(true);
    setErrorMsg('');
    try {
      const res = await API.post('/chat', {
        text: clean,
        roomType: activeRoom.roomType,
        target: activeRoom.target
      });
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
    if (!window.confirm('Delete this message?')) return;
    try {
      await API.delete(`/chat/${id}`);
      setMessages((prev) => prev.filter((m) => m._id !== id));
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Failed to delete message.');
    }
  };

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter((t) => t.toLowerCase().includes(q));
  }, [teams, search]);

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.department || '').toLowerCase().includes(q) ||
        String(p.employeeId || '').toLowerCase().includes(q)
    );
  }, [people, search]);

  let lastDateLabel = '';

  const renderSidebar = () => (
    <div className={`${compact ? 'w-full h-full' : 'w-full md:w-72 border-r border-slate-200'} flex flex-col bg-white shrink-0 min-h-0`}>
      {/* Sidebar Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#DC2C2B]" />
          <span className="text-sm font-bold text-slate-900">Chats</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search */}
      <div className="p-2.5 border-b border-slate-100 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team or person..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-900 outline-none focus:bg-white focus:border-slate-400"
          />
        </div>
      </div>

      {/* Rooms & Contacts List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {/* Common Everyone Group */}
        <div className="p-1.5">
          <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Common
          </p>
          <button
            type="button"
            onClick={() =>
              handleSelectRoom({
                roomType: 'global',
                target: '',
                name: 'Everyone',
                subtitle: 'Company-wide group chat'
              })
            }
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
              activeRoom.roomType === 'global'
                ? 'bg-red-50 text-slate-900'
                : 'hover:bg-slate-50 text-slate-800'
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-[#DC2C2B] text-white flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">Everyone</div>
              <div className="text-[11px] text-slate-500 truncate">All staff & admin</div>
            </div>
          </button>
        </div>

        {/* Team Chats */}
        {filteredTeams.length > 0 && (
          <div className="p-1.5">
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Team Chats
            </p>
            {filteredTeams.map((dept) => {
              const selected = activeRoom.roomType === 'team' && activeRoom.target === dept;
              return (
                <button
                  key={dept}
                  type="button"
                  onClick={() =>
                    handleSelectRoom({
                      roomType: 'team',
                      target: dept,
                      name: dept,
                      subtitle: 'Department team chat'
                    })
                  }
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                    selected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      selected ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{dept}</div>
                    <div className={`text-[11px] truncate ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      Team group
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Direct Messages */}
        <div className="p-1.5">
          <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Direct Messages ({filteredPeople.length})
          </p>
          {filteredPeople.length === 0 ? (
            <p className="text-xs text-slate-400 px-3 py-3">No matching people.</p>
          ) : (
            filteredPeople.map((p) => {
              const selected = activeRoom.roomType === 'direct' && String(activeRoom.target) === String(p._id);
              return (
                <button
                  key={p._id}
                  type="button"
                  onClick={() =>
                    handleSelectRoom({
                      roomType: 'direct',
                      target: String(p._id),
                      name: p.name,
                      subtitle: p.role === 'admin' ? 'Admin' : p.department || p.designation || 'Staff'
                    })
                  }
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                    selected ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      selected
                        ? 'bg-white/20 text-white'
                        : p.role === 'admin'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {getInitials(p.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{p.name}</div>
                    <div className={`text-[11px] truncate ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {p.role === 'admin' ? 'Admin' : p.department || p.employeeId}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  const renderChatWindow = () => (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-slate-50/40">
      {/* Chat Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-slate-200 bg-white shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {compact && (
            <button
              type="button"
              onClick={() => setShowListOnCompact(true)}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
              activeRoom.roomType === 'global'
                ? 'bg-[#DC2C2B] text-white'
                : activeRoom.roomType === 'team'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-800 text-white'
            }`}
          >
            {activeRoom.roomType === 'global' ? (
              <Users className="w-4 h-4" />
            ) : activeRoom.roomType === 'team' ? (
              <Building2 className="w-4 h-4" />
            ) : (
              getInitials(activeRoom.name)
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">{activeRoom.name}</h3>
            <p className="text-[11px] text-slate-500 truncate">{activeRoom.subtitle}</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2 bg-rose-50 border-b border-rose-200 text-xs font-semibold text-rose-700 flex items-center justify-between">
          <span className="truncate">{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="underline ml-2 cursor-pointer">
            OK
          </button>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
        {loadingMsgs ? (
          <div className="h-full flex items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
            <p className="text-xs font-bold text-slate-600">No messages yet</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Say hi to start chatting!</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = String(msg.senderId) === userId;
            const dateLabel = formatDateLabel(msg.createdAt);
            const showDateDivider = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;
            const canDelete = isMine || isAdmin;
            const showSenderName = !isMine && activeRoom.roomType !== 'direct';

            return (
              <React.Fragment key={msg._id}>
                {showDateDivider && (
                  <div className="flex items-center justify-center my-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-600 text-[10px] font-semibold">
                      {dateLabel}
                    </span>
                  </div>
                )}

                <div className={`group flex items-end gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}>
                  {showSenderName && (
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                        msg.senderRole === 'admin' ? 'bg-[#DC2C2B] text-white' : 'bg-slate-700 text-white'
                      }`}
                    >
                      {getInitials(msg.senderName)}
                    </div>
                  )}

                  <div className={`max-w-[82%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    {showSenderName && (
                      <div className="flex items-center gap-1.5 mb-0.5 px-1">
                        <span className="text-[11px] font-bold text-slate-800">{msg.senderName}</span>
                        {msg.senderRole === 'admin' && (
                          <span className="text-[9px] font-bold bg-red-100 text-red-700 px-1 rounded">Admin</span>
                        )}
                      </div>
                    )}
                    <div className={`flex items-center gap-1 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                      <div
                        className={`px-3 py-1.5 rounded-2xl text-xs sm:text-[13px] whitespace-pre-wrap break-words leading-relaxed ${
                          isMine
                            ? 'bg-slate-900 text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-900 rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(msg._id)}
                          title="Delete"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer transition"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-0.5 px-1">{formatTime(msg.createdAt)}</span>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="flex items-center gap-2 p-2.5 border-t border-slate-200 bg-white shrink-0">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Message ${activeRoom.name}...`}
          maxLength={2000}
          className="flex-1 px-3.5 py-2 rounded-xl bg-slate-100 border border-slate-200 focus:bg-white focus:border-slate-400 text-xs sm:text-sm text-slate-900 outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="p-2.5 rounded-xl bg-[#DC2C2B] hover:bg-[#b82221] disabled:bg-slate-300 disabled:cursor-not-allowed text-white transition cursor-pointer shrink-0"
          aria-label="Send"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );

  if (compact) {
    return (
      <div className="flex h-full w-full overflow-hidden">
        {showListOnCompact ? renderSidebar() : renderChatWindow()}
      </div>
    );
  }

  return (
    <div className="flex flex-col md:flex-row h-[calc(100vh-110px)] md:h-[calc(100vh-56px)] bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {renderSidebar()}
      {renderChatWindow()}
    </div>
  );
};

export default TeamChatPanel;
