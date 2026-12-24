import React, { useState, useEffect, useRef, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X,
  Copy,
  Check,
  ArrowUpRight,
  RotateCcw,
  ArrowUp,
  Maximize2,
  Minimize2,
  ArrowLeft
} from 'lucide-react';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';

const DOT_TONES = {
  green: 'bg-emerald-500',
  red: 'bg-rose-500',
  amber: 'bg-amber-500',
  blue: 'bg-blue-500',
  slate: 'bg-slate-400'
};

const VALUE_TONES = {
  green: 'text-slate-950',
  red: 'text-rose-700',
  amber: 'text-slate-950',
  blue: 'text-slate-950',
  slate: 'text-slate-950'
};

const getStatusDot = (badge = '') => {
  const b = String(badge).toLowerCase();
  if (/^(₹|rs|\+?91[\s-]?\d)/.test(b) || /\d+\s*(leads|pts|pcs|staff)$/.test(b) || /^\d{9,12}$/.test(b)) {
    return null;
  }
  if (/(direct visit|approved|paid|present|qualified|converted|confirmed|delivered|completed)/.test(b)) {
    return 'bg-emerald-500';
  }
  if (/(urgent|not in|absent|not attended|overdue|out of stock|rejected|cancelled|not set)/.test(b)) {
    return 'bg-rose-500';
  }
  if (/(pending|partial|review)/.test(b)) {
    return 'bg-amber-500';
  }
  if (/(interested|in progress|active|auto)/.test(b)) {
    return 'bg-indigo-500';
  }
  return 'bg-slate-400';
};

/**
 * MindNet-style luminous liquid-crystal holographic AI orb.
 * Container remains completely stationary; subtle fluid shimmer animates inside the glass sphere.
 */
const MindNetOrb = ({ size = 'md', idSuffix = 'orb' }) => {
  const dims =
    size === 'xl'
      ? 'w-14 h-14'
      : size === 'lg'
      ? 'w-12 h-12'
      : size === 'sm'
      ? 'w-7 h-7'
      : 'w-11 h-11';

  const gradA = `mindnet-grad-a-${idSuffix}`;
  const gradB = `mindnet-grad-b-${idSuffix}`;
  const clipId = `mindnet-clip-${idSuffix}`;

  return (
    <div
      className={`${dims} relative rounded-full shrink-0 flex items-center justify-center select-none`}
      style={{
        boxShadow:
          size === 'sm'
            ? '0 2px 8px rgba(99, 102, 241, 0.35)'
            : '0 10px 26px -4px rgba(99, 102, 241, 0.45), 0 4px 12px rgba(56, 189, 248, 0.3)'
      }}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full rounded-full overflow-visible">
        <defs>
          <clipPath id={clipId}>
            <circle cx="50" cy="50" r="48" />
          </clipPath>
          <radialGradient id={gradA} cx="32%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="32%" stopColor="#60A5FA" />
            <stop offset="68%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#312E81" />
          </radialGradient>
          <linearGradient id={gradB} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.9" />
            <stop offset="48%" stopColor="#C084FC" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#F472B6" stopOpacity="0.9" />
          </linearGradient>
        </defs>

        {/* Glass base sphere */}
        <circle cx="50" cy="50" r="48" fill={`url(#${gradA})`} />

        {/* Rotating internal liquid-glass ribbons */}
        <g clipPath={`url(#${clipId})`}>
          <g style={{ transformOrigin: '50px 50px', animation: 'spin 12s linear infinite' }}>
            <path
              d="M10,58 C25,22 72,18 92,48 C80,82 28,88 10,58 Z"
              fill={`url(#${gradB})`}
              opacity="0.82"
            />
            <path
              d="M18,32 C42,8 85,30 78,68 C62,90 18,74 18,32 Z"
              fill="#38BDF8"
              opacity="0.38"
            />
            <ellipse cx="64" cy="34" rx="26" ry="14" fill="#F0ABFC" opacity="0.55" transform="rotate(-28 64 34)" />
          </g>
        </g>

        {/* Crisp glass specular highlight & outer rim */}
        <ellipse cx="38" cy="24" rx="20" ry="9" fill="#FFFFFF" opacity="0.55" transform="rotate(-22 38 24)" />
        <circle cx="50" cy="50" r="47.2" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="2.2" />
      </svg>
    </div>
  );
};

/**
 * Render simple inline **bold** segments safely without dangerouslySetInnerHTML.
 */
const RichText = ({ text }) => {
  if (!text) return null;
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return (
    <span>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={idx} className="font-bold text-slate-950">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};

const EmsAssistantWidget = () => {
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState('All');
  const [bootstrap, setBootstrap] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const resolveAssetUrl = (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('data:')) return rawUrl;
    const base = String(API.defaults?.baseURL || '').replace(/\/api\/?$/i, '');
    return `${base}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  };

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!user || !isOpen) return;
    if (bootstrap) {
      setTimeout(() => inputRef.current?.focus(), 100);
      return;
    }

    let active = true;
    const loadBootstrap = async () => {
      try {
        const res = await API.get('/assistant/bootstrap', { headers: { 'x-skip-cache': 'true' } });
        if (!active || !res.data) return;
        setBootstrap(res.data);
        setMessages([
          {
            id: 'welcome',
            sender: 'bot',
            reply: `Hello **${res.data.userName}** (${res.data.roleLabel}). Ask me anything about live EMS data — Attendance, Approvals, Invoices, Inventory, Stove Prices, Calling Numbers, Leads, Tasks, Holidays, or Courier Rates.`,
            suggestions: res.data.quickPrompts || [],
            cards: [],
            actions: []
          }
        ]);
      } catch {
        if (!active) return;
        setMessages([
          {
            id: 'welcome-fallback',
            sender: 'bot',
            reply: `Welcome to **Friday**. Ask **"Today summary"**, **"Who is absent today?"**, or **"Stove price list"**.`,
            suggestions: ['Today company summary', 'Who is absent today?', 'Stove price list'],
            cards: [],
            actions: []
          }
        ]);
      }
      setTimeout(() => inputRef.current?.focus(), 100);
    };

    loadBootstrap();
    return () => {
      active = false;
    };
  }, [user, isOpen, bootstrap]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendQuery = async (queryText) => {
    const trimmed = String(queryText || input).trim();
    if (!trimmed || loading) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      sender: 'user',
      reply: trimmed
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    const startedAt = Date.now();
    const minThinkMs = 2200 + Math.floor(Math.random() * 600);

    const waitThinking = async () => {
      const remaining = Math.max(0, minThinkMs - (Date.now() - startedAt));
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
    };

    try {
      const res = await API.post(
        '/assistant/query',
        { message: trimmed },
        { headers: { 'x-skip-cache': 'true' } }
      );
      await waitThinking();
      const data = res.data || {};
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          reply: data.reply || 'Done.',
          cards: Array.isArray(data.cards) ? data.cards : [],
          actions: Array.isArray(data.actions) ? data.actions : [],
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : []
        }
      ]);
    } catch (err) {
      await waitThinking();
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'bot',
          reply: err.response?.data?.message || 'Unable to query EMS right now. Please try again.',
          cards: [],
          actions: [],
          suggestions: bootstrap?.quickPrompts?.slice(0, 4) || ['Today summary']
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    if (!bootstrap) {
      setMessages([]);
      return;
    }
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'bot',
        reply: `Session cleared. Ask me anything about **${bootstrap.roleLabel}** live data or pick a shortcut below.`,
        suggestions: bootstrap.quickPrompts || [],
        cards: [],
        actions: []
      }
    ]);
  };

  const handleCopy = async (text, cardKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(cardKey);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleNavigate = (path) => {
    if (!path) return;
    navigate(path);
    setIsOpen(false);
  };

  if (!user) return null;
  if (typeof window !== 'undefined' && window.location.pathname.includes('/chat')) return null;

  return (
    <>
      {/* Fixed Stationary Crystal AI Orb Launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-[136px] md:bottom-[88px] right-4 md:right-6 z-40 rounded-full cursor-pointer hover:scale-105 active:scale-95 transition-transform duration-200 focus:outline-none"
          title="Open Friday (Ctrl+/)"
        >
          <MindNetOrb size="xl" idSuffix="launcher" />
        </button>
      )}

      {/* MindNet-Inspired Floating AI Assistant Card */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 pointer-events-none">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/20 backdrop-blur-[2px] pointer-events-auto"
              onClick={() => setIsOpen(false)}
            />

            <motion.aside
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className={`pointer-events-auto fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-10 ${
                isExpanded
                  ? 'w-[calc(100vw-24px)] sm:w-[560px] lg:w-[580px] h-[700px]'
                  : 'w-[calc(100vw-24px)] sm:w-[430px] h-[585px]'
              } max-h-[90vh] rounded-[24px] bg-[#F1F5F9] border-2 border-slate-300 shadow-2xl flex flex-col overflow-hidden`}
            >
              {/* Header: Say hi -> Assistant [DESK] */}
              <div className="px-5 pt-4 pb-2.5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {messages.length > 1 && (
                    <button
                      type="button"
                      onClick={handleReset}
                      title="Back to Home"
                      className="w-8 h-8 rounded-full bg-white text-slate-700 hover:text-indigo-600 flex items-center justify-center shadow-sm border border-slate-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  <h2 className="text-[18px] font-black tracking-tight text-slate-950 flex items-center gap-1.5 truncate">
                    <span>Say hi → Friday</span>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider text-white shadow-sm"
                      style={{
                        background: 'linear-gradient(135deg, #6D5DFB 0%, #2B8CFF 100%)'
                      }}
                    >
                      DESK
                    </span>
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {messages.length > 1 && (
                    <button
                      type="button"
                      onClick={handleReset}
                      title="Reset chat"
                      className="w-8 h-8 rounded-full bg-white text-slate-600 hover:text-indigo-600 border border-slate-200/80 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsExpanded((v) => !v)}
                    title={isExpanded ? 'Compact size' : 'Expand chat'}
                    className="w-8 h-8 rounded-full bg-white text-slate-600 hover:text-indigo-600 border border-slate-200/80 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                  >
                    {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Close assistant"
                    className="w-8 h-8 rounded-full bg-white text-slate-600 hover:text-rose-600 border border-slate-200/80 flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Bordered Pure White Chat Container */}
              <div className="flex-1 flex flex-col overflow-hidden px-3.5">
                <div className="flex-1 overflow-y-auto bg-white rounded-[20px] shadow-[0_2px_12px_rgba(15,23,42,0.05)] border-2 border-slate-300 px-4 py-4 space-y-4">
                  {messages.map((msg, mIdx) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 12, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      {msg.sender === 'user' ? (
                        <div className="flex items-start justify-end gap-2 max-w-[85%]">
                          <div className="px-4 py-2.5 text-[13px] leading-relaxed bg-slate-900 border border-slate-800 text-white font-medium rounded-2xl rounded-tr-sm shadow-[0_2px_10px_rgba(15,23,42,0.12)]">
                            {msg.reply}
                          </div>
                          <div
                            className="w-7 h-7 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-sm ring-2 ring-white"
                            title={user?.name || 'You'}
                          >
                            {(user?.name || 'U')[0].toUpperCase()}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-start gap-2.5 max-w-[92%]">
                          <MindNetOrb size="sm" idSuffix={`msg-${mIdx}`} />
                          <div className="px-4 py-2.5 text-[13px] leading-relaxed bg-slate-50 border border-slate-300 text-slate-950 font-medium rounded-2xl rounded-tl-sm shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
                            <RichText text={msg.reply} />
                          </div>
                        </div>
                      )}

                      {/* Structured Data Cards */}
                      {msg.sender === 'bot' && msg.cards?.length > 0 && (
                        <div className="w-full mt-2.5 space-y-2.5">
                          {msg.cards.map((card, cIdx) => {
                            const cardKey = `${msg.id}-${cIdx}`;

                            if (card.type === 'metrics') {
                              return (
                                <div
                                  key={cardKey}
                                  className="bg-white border border-slate-300 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden"
                                >
                                  {card.title && (
                                    <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                                        {card.title}
                                      </span>
                                      <span className="text-[10px] font-extrabold text-emerald-700">LIVE</span>
                                    </div>
                                  )}
                                  <div className="grid grid-cols-2 divide-x divide-y divide-slate-200">
                                    {card.items?.map((item, iIdx) => (
                                      <div key={iIdx} className="px-4 py-3 bg-white">
                                        <div className="flex items-center gap-1.5">
                                          <span
                                            className={`w-2 h-2 rounded-full shrink-0 ${
                                              DOT_TONES[item.tone] || DOT_TONES.slate
                                            }`}
                                          />
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800 truncate">
                                            {item.label}
                                          </span>
                                        </div>
                                        <div
                                          className={`text-lg font-extrabold tracking-tight mt-1 tabular-nums truncate ${
                                            VALUE_TONES[item.tone] || VALUE_TONES.slate
                                          }`}
                                        >
                                          {item.value}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            }

                            if (card.type === 'list') {
                              return (
                                <div
                                  key={cardKey}
                                  className="bg-white border border-slate-300 rounded-2xl shadow-[0_1px_4px_rgba(15,23,42,0.04)] overflow-hidden"
                                >
                                  {card.title && (
                                    <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                                        {card.title}
                                      </span>
                                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                        {card.items?.length || 0}
                                      </span>
                                    </div>
                                  )}
                                  <div className="divide-y divide-slate-200 max-h-60 overflow-y-auto">
                                    {card.items?.map((item, iIdx) => {
                                      const dotColor = item.badge ? getStatusDot(item.badge) : null;
                                      return (
                                        <div
                                          key={iIdx}
                                          className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                                        >
                                          <div className="min-w-0">
                                            <div className="font-semibold text-[13px] text-slate-950 truncate leading-snug">
                                              {item.title}
                                            </div>
                                            {item.meta && (
                                              <div className="text-[11.5px] font-normal text-slate-600 truncate mt-0.5">
                                                {item.meta}
                                              </div>
                                            )}
                                          </div>
                                          {item.badge && (
                                            <div className="shrink-0 flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-900 tabular-nums">
                                              {dotColor && <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />}
                                              <span>{item.badge}</span>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            }

                            if (card.type === 'copyBlock') {
                              return (
                                <div
                                  key={cardKey}
                                  className="bg-white border border-slate-300 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden"
                                >
                                  <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                                      {card.title}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(card.copyText, cardKey)}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-slate-900 border border-slate-300 text-slate-950 hover:text-white transition-colors cursor-pointer"
                                    >
                                      {copiedId === cardKey ? (
                                        <>
                                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                                          Copied
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5" />
                                          Copy Summary
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <ul className="px-4 py-3 space-y-1.5 text-xs font-medium text-slate-900 bg-slate-50/40">
                                    {card.previewLines?.map((line, lIdx) => (
                                      <li key={lIdx} className="leading-relaxed flex items-start gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-700 mt-1.5 shrink-0" />
                                        <span>{line}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              );
                            }

                            if (card.type === 'photo' && card.url) {
                              const resolvedUrl = resolveAssetUrl(card.url);
                              return (
                                <div
                                  key={cardKey}
                                  className="bg-white border border-slate-300 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden"
                                >
                                  <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                                      {card.title || 'Check-In Photo'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewPhoto({
                                          url: resolvedUrl,
                                          fallbackUrl: card.fallbackUrl,
                                          title: card.title,
                                          caption: card.caption
                                        })
                                      }
                                      className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors cursor-pointer"
                                    >
                                      View Photo
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewPhoto({
                                        url: resolvedUrl,
                                        fallbackUrl: card.fallbackUrl,
                                        title: card.title,
                                        caption: card.caption
                                      })
                                    }
                                    className="w-full text-left block p-3 bg-slate-50/50 hover:bg-slate-100/70 transition-colors cursor-pointer"
                                  >
                                    <img
                                      src={resolvedUrl}
                                      alt={card.title || 'Attendance Photo'}
                                      onError={(e) => {
                                        if (card.fallbackUrl && e.currentTarget.src !== card.fallbackUrl) {
                                          e.currentTarget.src = card.fallbackUrl;
                                        }
                                      }}
                                      className="w-full max-h-56 object-contain rounded-xl border border-slate-200 bg-white"
                                      loading="lazy"
                                    />
                                    {card.caption && (
                                      <p className="mt-2 text-[11px] font-semibold text-slate-700">
                                        {card.caption}
                                      </p>
                                    )}
                                  </button>
                                </div>
                              );
                            }

                            return null;
                          })}
                        </div>
                      )}

                      {/* Suggestion Pills with Crisp Borders (Always Visible) */}
                      {msg.sender === 'bot' && msg.suggestions?.length > 0 && (
                        mIdx === 0 && messages.length === 1 ? (
                          <div className="w-full mt-2 space-y-2.5 rounded-2xl border border-slate-300 bg-slate-50/70 p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">
                                Quick Shortcuts
                              </span>
                              <div className="flex items-center gap-1">
                                {['All', 'Leads', 'Invoices', 'Stock'].map((tab) => (
                                  <button
                                    key={tab}
                                    type="button"
                                    onClick={() => setActiveTab(tab)}
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                      activeTab === tab
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white text-slate-900 border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
                                    }`}
                                  >
                                    {tab}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.suggestions
                                .filter((s) =>
                                  activeTab === 'All'
                                    ? true
                                    : activeTab === 'Leads'
                                    ? /lead|call|approval|visit|forward/i.test(s)
                                    : activeTab === 'Invoices'
                                    ? /invoice|due|price/i.test(s)
                                    : /stock|stove|inventory/i.test(s)
                                )
                                .map((sug, sIdx) => (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onClick={() => sendQuery(sug)}
                                    disabled={loading}
                                    className="px-3 py-1.5 text-xs font-semibold rounded-full bg-white hover:bg-indigo-600 hover:text-white text-slate-950 border border-slate-300 hover:border-indigo-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    {sug}
                                  </button>
                                ))}
                            </div>
                          </div>
                        ) : (
                          <div className="w-full flex flex-wrap gap-1.5 mt-2">
                            {msg.suggestions.map((sug, sIdx) => (
                              <button
                                key={sIdx}
                                type="button"
                                onClick={() => sendQuery(sug)}
                                disabled={loading}
                                className="px-3 py-1.5 text-xs font-semibold rounded-full bg-white hover:bg-indigo-600 hover:text-white text-indigo-800 border border-indigo-300 hover:border-indigo-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        )
                      )}
                    </motion.div>
                  ))}

                  {loading && (
                    <div className="flex items-center justify-start gap-2.5">
                      <MindNetOrb size="sm" idSuffix="loading" />
                      <div className="bg-slate-50 border border-slate-300 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
                        {[0, 1, 2].map((dotIdx) => (
                          <motion.span
                            key={dotIdx}
                            className="w-2 h-2 rounded-full bg-indigo-600 inline-block"
                            animate={{
                              y: [0, -5, 0],
                              opacity: [0.4, 1, 0.4],
                              scale: [0.9, 1.12, 0.9]
                            }}
                            transition={{
                              duration: 0.75,
                              repeat: Infinity,
                              ease: 'easeInOut',
                              delay: dotIdx * 0.15
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Clean Executive Input Composer */}
              <div className="px-3.5 pt-2.5 pb-3.5 shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendQuery(input);
                  }}
                  className="flex items-center gap-2 rounded-2xl bg-white border-2 border-slate-300 px-3 py-2 shadow-[0_2px_10px_rgba(15,23,42,0.04)] focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 transition-all"
                >
                  <button
                    type="button"
                    onClick={() => sendQuery('Today company summary')}
                    disabled={loading}
                    title="Today company summary"
                    className="rounded-full shrink-0 cursor-pointer hover:scale-105 active:scale-95 transition-transform focus:outline-none disabled:opacity-50"
                  >
                    <MindNetOrb size="sm" idSuffix="dock" />
                  </button>
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask Friday anything..."
                    className="flex-1 min-w-0 text-[13px] font-medium text-slate-950 bg-transparent focus:outline-none placeholder:text-slate-600"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || loading}
                    className="w-8 h-8 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
                    title="Send"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </form>
              </div>

              {/* In-Widget Photo Preview Popup */}
              {previewPhoto && (
                <div
                  className="absolute inset-0 z-20 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
                  onClick={() => setPreviewPhoto(null)}
                >
                  <div
                    className="w-full max-w-md bg-white rounded-2xl border-2 border-slate-300 shadow-2xl overflow-hidden"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 truncate">
                        {previewPhoto.title || 'Check-In Photo'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(null)}
                        className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                        title="Close"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-3 bg-slate-50">
                      <img
                        src={previewPhoto.url}
                        alt={previewPhoto.title || 'Check-In Photo'}
                        onError={(e) => {
                          if (previewPhoto.fallbackUrl && e.currentTarget.src !== previewPhoto.fallbackUrl) {
                            e.currentTarget.src = previewPhoto.fallbackUrl;
                          }
                        }}
                        className="w-full max-h-[60vh] object-contain rounded-xl border border-slate-200 bg-white"
                      />
                      {previewPhoto.caption && (
                        <p className="mt-2 text-xs font-semibold text-slate-800 text-center">
                          {previewPhoto.caption}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default EmsAssistantWidget;
