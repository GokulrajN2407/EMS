import React, { useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Send,
  Trash2,
  Loader2,
  Search,
  ArrowLeft,
  X,
  Users,
  Building2,
  MessageCircle,
  Check,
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

const AVATAR_PALETTE = [
  'bg-blue-100 text-blue-700',
  'bg-indigo-100 text-indigo-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-800',
  'bg-violet-100 text-violet-700',
  'bg-rose-100 text-rose-700',
  'bg-cyan-100 text-cyan-700'
];

const getAvatarColor = (name = '', role = '') => {
  if (role === 'admin') return 'bg-blue-600 text-white';
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
};

const getRoomKeyForUi = (roomType, target, userId) => {
  if (roomType === 'team') return `team:${String(target || '').trim().toLowerCase()}`;
  if (roomType === 'direct' && target && userId) {
    return `dm:${[String(userId), String(target)].sort().join(':')}`;
  }
  return 'global';
};

const formatPreviewTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const formatLastPreview = (lastMsg, roomType, userId) => {
  if (!lastMsg?.text) return '';
  if (String(lastMsg.senderId) === String(userId)) return `You: ${lastMsg.text}`;
  if (roomType !== 'direct') {
    const first = String(lastMsg.senderName || 'Staff').trim().split(/\s+/)[0];
    return `${first}: ${lastMsg.text}`;
  }
  return lastMsg.text;
};

const TeamChatPanel = ({ compact = false, onClose }) => {
  const { user } = useContext(AuthContext);
  const [teams, setTeams] = useState([]);
  const [people, setPeople] = useState([]);
  const [summaries, setSummaries] = useState({});
  const [search, setSearch] = useState('');
  const [listFilter, setListFilter] = useState('all'); // 'all' | 'groups' | 'people'
  const [activeRoom, setActiveRoom] = useState({
    roomType: 'global',
    target: '',
    name: 'Everyone',
    subtitle: 'Company-wide group'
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

  const fetchSummary = useCallback(async () => {
    try {
      const res = await API.get('/chat/summary', { headers: { 'x-skip-cache': 'true' } });
      if (res.data?.rooms && typeof res.data.rooms === 'object') {
        setSummaries(res.data.rooms);
      }
    } catch {
      // silent
    }
  }, []);

  const markRoomAsRead = useCallback(async (room) => {
    const key = getRoomKeyForUi(room.roomType, room.target, userId);
    setSummaries((prev) => {
      if (!prev[key]?.unreadCount) return prev;
      return {
        ...prev,
        [key]: { ...prev[key], unreadCount: 0 }
      };
    });
    try {
      await API.patch('/chat/read', { roomType: room.roomType, target: room.target });
    } catch {
      // silent
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    API.get('/chat/contacts', { headers: { 'x-skip-cache': 'true' } })
      .then((res) => {
        if (!active) return;
        setTeams(Array.isArray(res.data?.teams) ? res.data.teams : []);
        setPeople(Array.isArray(res.data?.people) ? res.data.people : []);
      })
      .catch(() => {});
    fetchSummary();
    const sumTimer = setInterval(fetchSummary, 4000);
    return () => {
      active = false;
      clearInterval(sumTimer);
    };
  }, [fetchSummary]);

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
      markRoomAsRead(room);
      setTimeout(() => scrollToBottom(false), 50);
    } catch (err) {
      if (roomKeyRef.current === currentKey) {
        setErrorMsg(err?.response?.data?.message || 'Could not load messages.');
        setMessages([]);
      }
    } finally {
      if (roomKeyRef.current === currentKey) setLoadingMsgs(false);
    }
  }, [markRoomAsRead]);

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
      const readReceipts = Array.isArray(res.data?.readReceipts) ? res.data.readReceipts : [];

      if (incoming.length > 0 || readReceipts.length > 0) {
        const shouldScroll = incoming.length > 0 && isNearBottom();
        const receiptMap = new Map(readReceipts.map((r) => [String(r._id), r.readBy || []]));
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => String(m._id)));
          let changed = false;
          const merged = prev.map((m) => {
            const updatedReadBy = receiptMap.get(String(m._id));
            if (updatedReadBy && updatedReadBy.length !== (m.readBy?.length || 0)) {
              changed = true;
              return { ...m, readBy: updatedReadBy };
            }
            return m;
          });
          incoming.forEach((m) => {
            if (!seen.has(String(m._id))) {
              merged.push(m);
              changed = true;
            }
          });
          return changed ? merged : prev;
        });
        if (incoming.length > 0) {
          lastTimestampRef.current = incoming[incoming.length - 1].createdAt;
          const hasFromOthers = incoming.some((m) => String(m.senderId) !== userId);
          if (hasFromOthers) markRoomAsRead(room);
          if (shouldScroll) setTimeout(() => scrollToBottom(true), 40);
        }
      }
    } catch {
      // silent poll
    }
  }, [activeRoom, userId, markRoomAsRead]);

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
        const rKey = getRoomKeyForUi(activeRoom.roomType, activeRoom.target, userId);
        setSummaries((prev) => ({
          ...prev,
          [rKey]: { lastMessage: newMsg, unreadCount: 0 }
        }));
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
    const list = q ? teams.filter((t) => t.toLowerCase().includes(q)) : [...teams];
    return list.sort((a, b) => {
      const tA = new Date(summaries[getRoomKeyForUi('team', a, userId)]?.lastMessage?.createdAt || 0).getTime();
      const tB = new Date(summaries[getRoomKeyForUi('team', b, userId)]?.lastMessage?.createdAt || 0).getTime();
      if (tB !== tA) return tB - tA;
      return String(a).localeCompare(String(b));
    });
  }, [teams, search, listFilter, summaries, userId]);

  const filteredPeople = useMemo(() => {
    if (listFilter === 'groups') return [];
    const q = search.trim().toLowerCase();
    const list = q
      ? people.filter(
          (p) =>
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.department || '').toLowerCase().includes(q) ||
            String(p.employeeId || '').toLowerCase().includes(q)
        )
      : [...people];
    return list.sort((a, b) => {
      const tA = new Date(summaries[getRoomKeyForUi('direct', String(a._id), userId)]?.lastMessage?.createdAt || 0).getTime();
      const tB = new Date(summaries[getRoomKeyForUi('direct', String(b._id), userId)]?.lastMessage?.createdAt || 0).getTime();
      if (tB !== tA) return tB - tA;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }, [people, search, listFilter, summaries, userId]);

  const showGlobal =
    listFilter !== 'people' &&
    (!search.trim() || 'everyone common group'.includes(search.trim().toLowerCase()));

  const totalRooms = (showGlobal ? 1 : 0) + teams.length + people.length;

  const renderSidebar = () => (
        <div
          className={`${
            compact ? 'w-full h-full' : 'w-full md:w-[300px] border-r border-slate-300'
          } flex flex-col bg-slate-50/70 shrink-0 min-h-0`}
        >
      {/* Header */}
      <div className="px-4 py-3.5 bg-white border-b border-slate-200/90 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-bold text-slate-900 tracking-tight">Messages</h2>
          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold tabular-nums">
            {totalRooms}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer transition"
            aria-label="Close chat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search & Filter */}
      <div className="p-3 space-y-2.5 bg-white border-b border-slate-100 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people or groups..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 border border-slate-300 focus:bg-white focus:border-blue-500 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition"
          />
        </div>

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
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                listFilter === tab.id
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rooms & People List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {showGlobal && (() => {
          const sum = summaries.global;
          const lastPreview = formatLastPreview(sum?.lastMessage, 'global', userId);
          const unread = activeRoom.roomType === 'global' ? 0 : (sum?.unreadCount || 0);
          return (
            <button
              type="button"
              onClick={() =>
                handleSelectRoom({
                  roomType: 'global',
                  target: '',
                  name: 'Everyone',
                  subtitle: `Company-wide group · ${people.length + 1} members`
                })
              }
              className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition cursor-pointer ${
                activeRoom.roomType === 'global'
                  ? 'bg-blue-600 text-white border border-blue-700 shadow-sm'
                  : 'border border-slate-200/70 bg-white/60 hover:bg-white hover:border-slate-300'
              }`}
            >
              <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                activeRoom.roomType === 'global' ? 'bg-white/20 text-white' : 'bg-blue-600 text-white shadow-xs'
              }`}>
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`text-[13px] font-bold truncate ${activeRoom.roomType === 'global' ? 'text-white' : 'text-slate-900'}`}>Everyone</span>
                  <span className={`text-[10px] font-medium shrink-0 tabular-nums ${
                    activeRoom.roomType === 'global'
                      ? 'text-blue-100'
                      : unread > 0
                      ? 'text-emerald-600 font-bold'
                      : 'text-slate-400'
                  }`}>
                    {sum?.lastMessage ? formatPreviewTime(sum.lastMessage.createdAt) : 'Common'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-0.5">
                  <p className={`text-[11px] truncate ${
                    activeRoom.roomType === 'global'
                      ? 'text-blue-100'
                      : unread > 0
                      ? 'text-slate-800 font-semibold'
                      : 'text-slate-500'
                  }`}>
                    {lastPreview || 'All staff & admin'}
                  </p>
                  {unread > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })()}

        {filteredTeams.length > 0 && (
          <div className="pt-2">
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Team Groups
            </p>
            <div className="space-y-0.5">
              {filteredTeams.map((dept) => {
                const selected = activeRoom.roomType === 'team' && activeRoom.target === dept;
                const rKey = getRoomKeyForUi('team', dept, userId);
                const sum = summaries[rKey];
                const lastPreview = formatLastPreview(sum?.lastMessage, 'team', userId);
                const unread = selected ? 0 : (sum?.unreadCount || 0);
                return (
                  <button
                    key={dept}
                    type="button"
                    onClick={() =>
                      handleSelectRoom({
                        roomType: 'team',
                        target: dept,
                        name: dept,
                        subtitle: 'Department team group'
                      })
                    }
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                      selected
                        ? 'bg-blue-600 text-white border border-blue-700 shadow-sm'
                        : 'border border-slate-200/70 bg-white/60 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      selected ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
                    }`}>
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`text-[13px] font-semibold truncate ${selected ? 'text-white' : 'text-slate-900'}`}>{dept}</span>
                        {sum?.lastMessage && (
                          <span className={`text-[10px] shrink-0 tabular-nums ${
                            selected ? 'text-blue-100' : unread > 0 ? 'text-emerald-600 font-bold' : 'text-slate-400'
                          }`}>
                            {formatPreviewTime(sum.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-0.5">
                        <p className={`text-[11px] truncate ${
                          selected ? 'text-blue-100' : unread > 0 ? 'text-slate-800 font-semibold' : 'text-slate-500'
                        }`}>
                          {lastPreview || 'Team group'}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {filteredPeople.length > 0 && (
          <div className="pt-2">
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              People ({filteredPeople.length})
            </p>
            <div className="space-y-0.5">
              {filteredPeople.map((p) => {
                const selected = activeRoom.roomType === 'direct' && String(activeRoom.target) === String(p._id);
                const rKey = getRoomKeyForUi('direct', String(p._id), userId);
                const sum = summaries[rKey];
                const lastPreview = formatLastPreview(sum?.lastMessage, 'direct', userId);
                const unread = selected ? 0 : (sum?.unreadCount || 0);
                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() =>
                      handleSelectRoom({
                        roomType: 'direct',
                        target: String(p._id),
                        name: p.name,
                        subtitle: p.role === 'admin' ? 'Administrator · Private chat' : `${p.department || 'Staff'} · Private chat`
                      })
                    }
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                      selected
                        ? 'bg-blue-600 text-white border border-blue-700 shadow-sm'
                        : 'border border-slate-200/70 bg-white/60 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        selected ? 'bg-white/20 text-white' : getAvatarColor(p.name, p.role)
                      }`}
                    >
                      {getInitials(p.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`text-[13px] font-semibold truncate ${selected ? 'text-white' : 'text-slate-900'}`}>{p.name}</span>
                        {sum?.lastMessage ? (
                          <span className={`text-[10px] shrink-0 tabular-nums ${
                            selected ? 'text-blue-100' : unread > 0 ? 'text-emerald-600 font-bold' : 'text-slate-400'
                          }`}>
                            {formatPreviewTime(sum.lastMessage.createdAt)}
                          </span>
                        ) : p.role === 'admin' ? (
                          <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                            selected ? 'bg-white/20 text-white' : 'text-blue-700 bg-blue-100'
                          }`}>
                            Admin
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center justify-between gap-1.5 mt-0.5">
                        <p className={`text-[11px] truncate ${
                          selected ? 'text-blue-100' : unread > 0 ? 'text-slate-800 font-semibold' : 'text-slate-500'
                        }`}>
                          {lastPreview || (p.role === 'admin' ? 'Admin' : p.department || p.employeeId)}
                        </p>
                        {unread > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!showGlobal && filteredTeams.length === 0 && filteredPeople.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-8">No matching people or groups.</p>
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
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {compact && (
              <button
                type="button"
                onClick={() => setShowListOnCompact(true)}
                className="p-1.5 -ml-1 rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0 transition"
                aria-label="Back to messages"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                activeRoom.roomType === 'global'
                  ? 'bg-blue-600 text-white'
                  : activeRoom.roomType === 'team'
                  ? 'bg-indigo-100 text-indigo-700'
                  : getAvatarColor(activeRoom.name)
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
              <div className="flex items-center gap-1.5">
                <h3 className="text-[14px] font-bold text-slate-900 leading-tight truncate">
                  {activeRoom.name}
                </h3>
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Active" />
              </div>
              <p className="text-[11px] text-slate-500 leading-tight truncate">
                {activeRoom.subtitle}
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0 transition"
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

        {/* Messages Canvas */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 bg-slate-50/50 space-y-1.5">
          {loadingMsgs ? (
            <div className="h-full flex items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
                <MessageCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-800">No messages yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Send a message to start chatting in {activeRoom.name}.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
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
              const showHeader = !isMine && !isGrouped && activeRoom.roomType !== 'direct';

              return (
                <React.Fragment key={msg._id}>
                  {showDateDivider && (
                    <div className="flex items-center justify-center my-3">
                      <span className="px-3 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500 text-[10.5px] font-semibold shadow-2xs">
                        {dateLabel}
                      </span>
                    </div>
                  )}

                  <div
                    className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'} ${
                      isGrouped ? 'mt-0.5' : 'mt-2.5'
                    }`}
                  >
                    {/* Left Avatar Column for others */}
                    {!isMine && (
                      <div className="w-7 shrink-0">
                        {!isGrouped && (
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold ${getAvatarColor(
                              msg.senderName,
                              msg.senderRole
                            )}`}
                            title={msg.senderName}
                          >
                            {getInitials(msg.senderName)}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Delete button (left of own bubble) */}
                    {canDelete && isMine && (
                      <button
                        type="button"
                        onClick={() => handleDelete(msg._id)}
                        title="Delete message"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer mb-4"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <div className={`max-w-[78%] sm:max-w-[68%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                      {showHeader && (
                        <div className="flex items-center gap-1.5 mb-1 ml-1">
                          <span className="text-[11px] font-bold text-slate-700">{msg.senderName}</span>
                          {msg.senderRole === 'admin' && (
                            <span className="text-[9.5px] font-bold bg-blue-100 text-blue-700 px-1.5 py-0.2 rounded-full">
                              Admin
                            </span>
                          )}
                        </div>
                      )}

                      <div
                        className={`px-3.5 py-2 text-[13px] whitespace-pre-wrap break-words leading-relaxed ${
                          isMine
                            ? 'bg-blue-600 text-white rounded-2xl rounded-br-sm shadow-[0_2px_6px_rgba(37,99,235,0.2)]'
                            : 'bg-white border border-slate-300 text-slate-800 rounded-2xl rounded-bl-sm shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {(() => {
                        const seenByOthers = isMine
                          ? (Array.isArray(msg.readBy) ? msg.readBy : []).filter(
                              (id) => String(id) !== userId
                            ).length
                          : 0;
                        const isSeen = seenByOthers > 0;
                        const seenTitle =
                          activeRoom.roomType === 'direct'
                            ? isSeen
                              ? 'Seen'
                              : 'Sent'
                            : isSeen
                            ? `Seen by ${seenByOthers}`
                            : 'Sent';
                        return (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] text-slate-400 mt-0.5 px-1 tabular-nums ${
                              isGrouped && !isMine ? 'hidden group-hover:inline-flex' : ''
                            }`}
                            title={isMine ? seenTitle : undefined}
                          >
                            <span>{formatTime(msg.createdAt)}</span>
                            {isMine &&
                              (isSeen ? (
                                <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-slate-400" />
                              ))}
                          </span>
                        );
                      })()}
                    </div>

                    {/* Delete button (right of other's bubble for Admin) */}
                    {canDelete && !isMine && (
                      <button
                        type="button"
                        onClick={() => handleDelete(msg._id)}
                        title="Delete message"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer mb-4"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Modern Pill Composer */}
        <form
          onSubmit={handleSend}
          className="flex items-center gap-2.5 px-4 py-3 bg-white border-t border-slate-300 shrink-0"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Write a message to ${activeRoom.name}...`}
            maxLength={2000}
            className="flex-1 px-4 py-2.5 rounded-full bg-slate-50 border border-slate-300 focus:bg-white focus:border-blue-500 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none transition"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-full bg-blue-600 hover:bg-blue-700 border border-blue-700 disabled:bg-slate-100 disabled:border-slate-300 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0"
            aria-label="Send"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {!compact && <span>Send</span>}
          </button>
        </form>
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
    <div className="flex flex-col md:flex-row h-[calc(100vh-110px)] md:h-[calc(100vh-56px)] bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
      {renderSidebar()}
      {renderChatWindow()}
    </div>
  );
};

export default TeamChatPanel;
