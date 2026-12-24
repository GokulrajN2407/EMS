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
  Building2,
  CheckCheck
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

const SENDER_NAME_COLORS = [
  'text-[#067568]',
  'text-[#1D4ED8]',
  'text-[#B45309]',
  'text-[#7C3AED]',
  'text-[#BE185D]',
  'text-[#047857]'
];

const getSenderColor = (name = '') => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return SENDER_NAME_COLORS[Math.abs(hash) % SENDER_NAME_COLORS.length];
};

const TeamChatPanel = ({ compact = false, onClose }) => {
  const { user } = useContext(AuthContext);
  const [teams, setTeams] = useState([]);
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState('');
  const [listFilter, setListFilter] = useState('all'); // 'all' | 'groups' | 'people'
  const [activeRoom, setActiveRoom] = useState({
    roomType: 'global',
    target: '',
    name: 'Everyone',
    subtitle: 'All staff & admin'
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
    if (listFilter === 'groups') return [];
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
    (!search.trim() || 'everyone common group'.includes(search.trim().toLowerCase()));

  let lastDateLabel = '';

  const renderSidebar = () => (
    <div
      className={`${
        compact ? 'w-full h-full' : 'w-full md:w-[320px] border-r border-[#E9EDEF]'
      } flex flex-col bg-white shrink-0 min-h-0`}
    >
      {/* WhatsApp Header */}
      <div className="px-4 py-3 bg-[#075E54] text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-xs font-bold">
            {getInitials(user?.name || 'SM')}
          </div>
          <div>
            <div className="text-[15px] font-semibold leading-tight">SM Chat</div>
            <div className="text-[10.5px] text-emerald-100 leading-tight">Everyone • Teams • Direct</div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15 cursor-pointer"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="px-2.5 py-2 bg-white border-b border-[#F0F2F5] shrink-0 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#54656F] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search or start new chat"
            className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#F0F2F5] text-[13px] text-[#111B21] placeholder:text-[#667781] outline-none"
          />
        </div>

        {/* WhatsApp Filter Chips */}
        <div className="flex items-center gap-1.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'groups', label: 'Groups' },
            { id: 'people', label: 'People' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setListFilter(tab.id)}
              className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition cursor-pointer ${
                listFilter === tab.id
                  ? 'bg-[#D9FDD3] text-[#005C4B] font-semibold'
                  : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Rows */}
      <div className="flex-1 overflow-y-auto bg-white">
        {showGlobal && (
          <button
            type="button"
            onClick={() =>
              handleSelectRoom({
                roomType: 'global',
                target: '',
                name: 'Everyone',
                subtitle: 'All staff & admin'
              })
            }
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 border-b border-[#F0F2F5] text-left transition cursor-pointer ${
              activeRoom.roomType === 'global' ? 'bg-[#F0F2F5]' : 'hover:bg-[#F5F6F6]'
            }`}
          >
            <div className="w-11 h-11 rounded-full bg-[#00A884] text-white flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium text-[#111B21] truncate">Everyone</span>
                <span className="text-[10px] font-semibold text-[#00A884] bg-[#D9FDD3] px-1.5 py-0.5 rounded-full">
                  Common
                </span>
              </div>
              <p className="text-[12px] text-[#667781] truncate">All SM Groups staff & admin</p>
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
                  subtitle: 'Team group chat'
                })
              }
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 border-b border-[#F0F2F5] text-left transition cursor-pointer ${
                selected ? 'bg-[#F0F2F5]' : 'hover:bg-[#F5F6F6]'
              }`}
            >
              <div className="w-11 h-11 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-medium text-[#111B21] truncate">{dept}</span>
                  <span className="text-[10px] text-[#667781]">Group</span>
                </div>
                <p className="text-[12px] text-[#667781] truncate">Department team chat</p>
              </div>
            </button>
          );
        })}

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
                  subtitle: p.role === 'admin' ? 'Admin' : p.department || p.designation || 'Staff'
                })
              }
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 border-b border-[#F0F2F5] text-left transition cursor-pointer ${
                selected ? 'bg-[#F0F2F5]' : 'hover:bg-[#F5F6F6]'
              }`}
            >
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center text-[13px] font-semibold shrink-0 ${
                  p.role === 'admin' ? 'bg-[#075E54] text-white' : 'bg-[#DFE5E7] text-[#54656F]'
                }`}
              >
                {getInitials(p.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-medium text-[#111B21] truncate">{p.name}</span>
                  {p.role === 'admin' && (
                    <span className="text-[9.5px] font-semibold text-[#005C4B] bg-[#D9FDD3] px-1.5 py-0.5 rounded-full">
                      Admin
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#667781] truncate">
                  {p.role === 'admin' ? 'Administrator' : p.department || p.employeeId}
                </p>
              </div>
            </button>
          );
        })}

        {!showGlobal && filteredTeams.length === 0 && filteredPeople.length === 0 && (
          <p className="text-xs text-[#667781] text-center py-8">No chats found.</p>
        )}
      </div>
    </div>
  );

  const renderChatWindow = () => (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#EFEAE2]">
      {/* WhatsApp Active Chat Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#075E54] text-white shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {compact && (
            <button
              type="button"
              onClick={() => setShowListOnCompact(true)}
              className="p-1.5 rounded-full hover:bg-white/15 text-white cursor-pointer shrink-0"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-xs font-semibold shrink-0">
            {activeRoom.roomType === 'global' ? (
              <Users className="w-4 h-4" />
            ) : activeRoom.roomType === 'team' ? (
              <Building2 className="w-4 h-4" />
            ) : (
              getInitials(activeRoom.name)
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold leading-tight truncate">{activeRoom.name}</h3>
            <p className="text-[11px] text-emerald-100 leading-tight truncate">{activeRoom.subtitle}</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15 cursor-pointer shrink-0"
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

      {/* WhatsApp Wallpaper Message Area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 space-y-1.5"
        style={{
          backgroundImage:
            'radial-gradient(rgba(11, 20, 26, 0.045) 1px, transparent 1px)',
          backgroundSize: '18px 18px'
        }}
      >
        {loadingMsgs ? (
          <div className="h-full flex items-center justify-center gap-2 text-[#54656F] text-xs">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading messages...
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <div className="px-4 py-2.5 rounded-xl bg-[#FFF3C4] text-[#54656F] text-[11.5px] shadow-2xs">
              No messages yet. Say hi to start the conversation!
            </div>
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
                  <div className="flex items-center justify-center my-2">
                    <span className="px-3 py-1 rounded-lg bg-white/95 text-[#54656F] text-[10.5px] font-medium shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                      {dateLabel}
                    </span>
                  </div>
                )}

                <div className={`group flex items-end gap-1 ${isMine ? 'justify-end' : 'justify-start'}`}>
                  {canDelete && isMine && (
                    <button
                      type="button"
                      onClick={() => handleDelete(msg._id)}
                      title="Delete message"
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-[#667781] hover:text-rose-600 cursor-pointer transition mb-1"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}

                  <div
                    className={`max-w-[82%] sm:max-w-[72%] px-2.5 pt-1.5 pb-1 rounded-lg shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                      isMine
                        ? 'bg-[#D9FDD3] text-[#111B21] rounded-tr-none'
                        : 'bg-white text-[#111B21] rounded-tl-none'
                    }`}
                  >
                    {showSenderName && (
                      <div className={`text-[11px] font-semibold leading-tight mb-0.5 ${getSenderColor(msg.senderName)}`}>
                        {msg.senderName}
                        {msg.senderRole === 'admin' && (
                          <span className="ml-1 text-[9px] font-semibold text-[#54656F]">(Admin)</span>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap items-end gap-x-2">
                      <span className="text-[13px] whitespace-pre-wrap break-words leading-snug">
                        {msg.text}
                      </span>
                      <span className="text-[9.5px] text-[#667781] ml-auto inline-flex items-center gap-0.5 leading-none pb-0.5 shrink-0">
                        {formatTime(msg.createdAt)}
                        {isMine && <CheckCheck className="w-3 h-3 text-[#53BDEB]" />}
                      </span>
                    </div>
                  </div>

                  {canDelete && !isMine && (
                    <button
                      type="button"
                      onClick={() => handleDelete(msg._id)}
                      title="Delete message"
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-[#667781] hover:text-rose-600 cursor-pointer transition mb-1"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* WhatsApp Input Bar */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 px-2.5 py-2 bg-[#F0F2F5] shrink-0"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message"
          maxLength={2000}
          className="flex-1 px-4 py-2 rounded-full bg-white text-[13.5px] text-[#111B21] placeholder:text-[#667781] outline-none shadow-[0_1px_1px_rgba(11,20,26,0.06)]"
        />
        <button
          type="submit"
          disabled={!text.trim() || sending}
          className="w-10 h-10 rounded-full bg-[#00A884] hover:bg-[#008F6F] disabled:bg-[#B2DFD5] disabled:cursor-not-allowed text-white flex items-center justify-center transition cursor-pointer shrink-0 shadow-xs"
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
    <div className="flex flex-col md:flex-row h-[calc(100vh-110px)] md:h-[calc(100vh-56px)] bg-white rounded-2xl border border-[#E9EDEF] shadow-sm overflow-hidden">
      {renderSidebar()}
      {renderChatWindow()}
    </div>
  );
};

export default TeamChatPanel;
