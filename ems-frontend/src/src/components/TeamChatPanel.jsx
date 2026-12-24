import React, { useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Send,
  Trash2,
  Loader2,
  Search,
  ArrowLeft,
  X,
  Hash,
  Users,
  MessageSquare
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';

const formatTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();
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

const AVATAR_TONES = [
  'bg-slate-800 text-white',
  'bg-zinc-700 text-white',
  'bg-stone-700 text-white',
  'bg-neutral-800 text-white',
  'bg-slate-600 text-white'
];

const getAvatarTone = (name = '', role = '') => {
  if (role === 'admin') return 'bg-[#DC2C2B] text-white';
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
};

const TeamChatPanel = ({ compact = false, onClose }) => {
  const { user } = useContext(AuthContext);
  const [teams, setTeams] = useState([]);
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState('');
  const [listFilter, setListFilter] = useState('all'); // 'all' | 'channels' | 'people'
  const [activeRoom, setActiveRoom] = useState({
    roomType: 'global',
    target: '',
    name: 'Everyone',
    subtitle: 'Company-wide channel · All staff & admin'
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
    if (listFilter === 'people') return [];
    const q = search.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter((t) => t.toLowerCase().includes(q));
  }, [teams, search, listFilter]);

  const filteredPeople = useMemo(() => {
    if (listFilter === 'channels') return [];
    const q = search.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.department || '').toLowerCase().includes(q) ||
        String(p.employeeId || '').toLowerCase().includes(q)
    );
  }, [people, search, listFilter]);

  const showGlobal =
    listFilter !== 'people' &&
    (!search.trim() || 'everyone common channel'.includes(search.trim().toLowerCase()));

  const renderSidebar = () => (
    <div
      className={`${
        compact ? 'w-full h-full' : 'w-full md:w-72 border-r border-slate-200'
      } flex flex-col bg-slate-50/70 shrink-0 min-h-0`}
    >
      {/* Sidebar Header */}
      <div className="px-4 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#DC2C2B]" />
            <h2 className="text-[14px] font-bold text-slate-900 tracking-tight">Workspace Chat</h2>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5 pl-4">The SM Groups</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search + Segmented Control */}
      <div className="p-3 space-y-2.5 border-b border-slate-200/80 bg-white shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find channel or member..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-slate-400 transition"
          />
        </div>

        <div className="grid grid-cols-3 p-0.5 rounded-lg bg-slate-100 border border-slate-200/70">
          {[
            { id: 'all', label: 'All' },
            { id: 'channels', label: 'Channels' },
            { id: 'people', label: 'People' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setListFilter(tab.id)}
              className={`py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                listFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Channel & Member Directory */}
      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        {(showGlobal || filteredTeams.length > 0) && (
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Channels
            </p>

            {showGlobal && (
              <button
                type="button"
                onClick={() =>
                  handleSelectRoom({
                    roomType: 'global',
                    target: '',
                    name: 'Everyone',
                    subtitle: 'Company-wide channel · All staff & admin'
                  })
                }
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition cursor-pointer relative ${
                  activeRoom.roomType === 'global'
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80'
                    : 'text-slate-700 hover:bg-slate-200/50'
                }`}
              >
                {activeRoom.roomType === 'global' && (
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#DC2C2B]" />
                )}
                <div className="w-7 h-7 rounded-md bg-[#DC2C2B]/10 text-[#DC2C2B] flex items-center justify-center shrink-0">
                  <Users className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold truncate">Everyone</div>
                  <div className="text-[10.5px] text-slate-400 truncate">All staff & admin</div>
                </div>
              </button>
            )}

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
                      subtitle: 'Department team channel'
                    })
                  }
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition cursor-pointer relative ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80'
                      : 'text-slate-700 hover:bg-slate-200/50'
                  }`}
                >
                  {selected && (
                    <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#DC2C2B]" />
                  )}
                  <div className="w-7 h-7 rounded-md bg-slate-200/70 text-slate-600 flex items-center justify-center shrink-0">
                    <Hash className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[12.5px] font-medium truncate">{dept}</span>
                </button>
              );
            })}
          </div>
        )}

        {filteredPeople.length > 0 && (
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Direct Messages
            </p>
            {filteredPeople.map((p) => {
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
                      subtitle: p.role === 'admin' ? 'Administrator · Private' : `${p.department || 'Staff'} · Private`
                    })
                  }
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition cursor-pointer relative ${
                    selected
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-slate-200/80'
                      : 'text-slate-700 hover:bg-slate-200/50'
                  }`}
                >
                  {selected && (
                    <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#DC2C2B]" />
                  )}
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center text-[10.5px] font-bold shrink-0 ${getAvatarTone(
                      p.name,
                      p.role
                    )}`}
                  >
                    {getInitials(p.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-medium truncate">{p.name}</div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {p.role === 'admin' ? 'Admin' : p.department || p.employeeId}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {!showGlobal && filteredTeams.length === 0 && filteredPeople.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-8">No matching channels or members.</p>
        )}
      </div>
    </div>
  );

  const renderChatWindow = () => {
    let lastDateLabel = '';
    let prevSenderId = '';
    let prevCreatedAt = 0;

    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
        {/* Clean Editorial Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {compact && (
              <button
                type="button"
                onClick={() => setShowListOnCompact(true)}
                className="p-1.5 -ml-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
                aria-label="Back to channels"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                activeRoom.roomType === 'global'
                  ? 'bg-[#DC2C2B]/10 text-[#DC2C2B]'
                  : activeRoom.roomType === 'team'
                  ? 'bg-slate-100 text-slate-700'
                  : 'bg-slate-900 text-white'
              }`}
            >
              {activeRoom.roomType === 'global' ? (
                <Users className="w-4 h-4" />
              ) : activeRoom.roomType === 'team' ? (
                <Hash className="w-4 h-4" />
              ) : (
                getInitials(activeRoom.name)
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-[14px] font-bold text-slate-900 leading-tight truncate">
                {activeRoom.name}
              </h3>
              <p className="text-[11px] text-slate-500 leading-tight truncate">
                {activeRoom.subtitle}
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0"
              aria-label="Close chat"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-xs font-medium text-rose-700 flex items-center justify-between">
            <span className="truncate">{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} className="underline ml-2 cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Unified Left-Aligned Message Feed (Unique to SM Groups — NOT WhatsApp bubbles) */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3">
          {loadingMsgs ? (
            <div className="h-full flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mb-3">
                <MessageSquare className="w-5 h-5 text-slate-400" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                Start talking in {activeRoom.name}
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Messages here are visible only to {activeRoom.roomType === 'global' ? 'SM Groups staff & admin' : activeRoom.roomType === 'team' ? `the ${activeRoom.name} team` : `you and ${activeRoom.name}`}.
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {messages.map((msg) => {
                const isMine = String(msg.senderId) === userId;
                const dateLabel = formatDateLabel(msg.createdAt);
                const showDateDivider = dateLabel !== lastDateLabel;
                const msgTimeMs = new Date(msg.createdAt).getTime();
                const isGrouped =
                  !showDateDivider &&
                  prevSenderId === String(msg.senderId) &&
                  msgTimeMs - prevCreatedAt < 5 * 60 * 1000;

                lastDateLabel = dateLabel;
                prevSenderId = String(msg.senderId);
                prevCreatedAt = msgTimeMs;
                const canDelete = isMine || isAdmin;

                return (
                  <React.Fragment key={msg._id}>
                    {showDateDivider && (
                      <div className="flex items-center gap-3 my-4">
                        <div className="h-px bg-slate-200 flex-1" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {dateLabel}
                        </span>
                        <div className="h-px bg-slate-200 flex-1" />
                      </div>
                    )}

                    <div
                      className={`group relative flex items-start gap-3 px-2.5 -mx-2.5 rounded-lg transition-colors hover:bg-slate-50 ${
                        isGrouped ? 'py-0.5' : 'pt-2.5 pb-1'
                      } ${isMine ? 'border-l-2 border-[#DC2C2B]/70 bg-red-50/20 hover:bg-red-50/40' : ''}`}
                    >
                      {/* Avatar Column (only shown on first message of a group) */}
                      <div className="w-8 shrink-0 flex justify-center">
                        {isGrouped ? (
                          <span className="text-[9.5px] text-slate-300 opacity-0 group-hover:opacity-100 leading-5 tabular-nums select-none">
                            {formatTime(msg.createdAt).replace(' AM', '').replace(' PM', '')}
                          </span>
                        ) : (
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-bold ${getAvatarTone(
                              msg.senderName,
                              msg.senderRole
                            )}`}
                          >
                            {getInitials(msg.senderName)}
                          </div>
                        )}
                      </div>

                      {/* Content Column */}
                      <div className="flex-1 min-w-0">
                        {!isGrouped && (
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-0.5">
                            <span className="text-[13px] font-bold text-slate-900">
                              {isMine ? 'You' : msg.senderName}
                            </span>
                            {msg.senderRole === 'admin' ? (
                              <span className="text-[10px] font-semibold text-[#DC2C2B]">Admin</span>
                            ) : msg.senderDepartment ? (
                              <span className="text-[10.5px] text-slate-400">{msg.senderDepartment}</span>
                            ) : null}
                            <span className="text-[10.5px] text-slate-400 tabular-nums">
                              {formatTime(msg.createdAt)}
                            </span>
                          </div>
                        )}
                        <p className="text-[13.5px] text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                          {msg.text}
                        </p>
                      </div>

                      {/* Hover Delete Action */}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(msg._id)}
                          title="Delete message"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Clean Composer Card */}
        <div className="p-3 bg-white border-t border-slate-100 shrink-0">
          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 rounded-xl bg-white border border-slate-200 focus-within:border-slate-400 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition"
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Message ${activeRoom.roomType === 'direct' ? activeRoom.name : `# ${activeRoom.name}`}...`}
              maxLength={2000}
              className="flex-1 bg-transparent text-[13.5px] text-slate-900 placeholder:text-slate-400 outline-none py-1"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-[#DC2C2B] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-semibold transition cursor-pointer shrink-0"
              aria-label="Send"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {!compact && <span>Send</span>}
            </button>
          </form>
        </div>
      </div>
    );
  };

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
