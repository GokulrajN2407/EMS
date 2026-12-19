import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Play, 
  Pause,
  Sparkles
} from 'lucide-react';

const REACTION_EMOJIS = ['❤️', '🎉', '👏', '🔥', '✨'];
const STORY_DURATION = 5000; // 5 seconds per slide in auto-play

/**
 * FestivalCelebrationPopup
 * Pure Light Theme, Luxe Frame Pop-up Modal with Floating Emoji Particles on Reaction
 */
const FestivalCelebrationPopup = ({ user }) => {
  const navigate = useNavigate();
  const [activeAlbums, setActiveAlbums] = useState([]);
  const [currentAlbumIndex, setCurrentAlbumIndex] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const [reactions, setReactions] = useState([]);
  const [reacting, setReacting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [floatingParticles, setFloatingParticles] = useState([]);
  const [badgeDismissed, setBadgeDismissed] = useState(false);

  // Today's YYYY-MM-DD
  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const activeAlbum = activeAlbums[currentAlbumIndex] || null;
  const photos = activeAlbum?.photos || [];
  const currentPhoto = photos[currentPhotoIndex] || null;

  // Fetch active celebration albums
  useEffect(() => {
    let isMounted = true;
    API.get('/memories/active-popups', { headers: { 'x-skip-cache': 'true' } })
      .then(res => {
        if (!isMounted) return;
        const list = Array.isArray(res.data) ? res.data : (res.data?.albums || []);
        setActiveAlbums(list);

        if (list.length > 0) {
          const firstAlbum = list[0];
          setReactions(firstAlbum.reactions || []);
          // Always show popup on every visit / open as requested
          setIsModalOpen(true);
        }
      })
      .catch(err => {
        console.warn('Could not load active festival popups:', err.message);
      });

    return () => { isMounted = false; };
  }, [todayStr]);

  // Sync reactions when activeAlbum changes
  useEffect(() => {
    if (activeAlbum) {
      setReactions(activeAlbum.reactions || []);
      setCurrentPhotoIndex(0);
      setProgress(0);
    }
  }, [activeAlbum]);

  // Story Auto-Play Timer
  useEffect(() => {
    if (!isModalOpen || isPaused || photos.length <= 1) return;

    const interval = 50; // update progress every 50ms
    const step = (interval / STORY_DURATION) * 100;

    const timer = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          setCurrentPhotoIndex(p => (p + 1) % photos.length);
          return 0;
        }
        return prev + step;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [isModalOpen, isPaused, photos.length, currentPhotoIndex]);

  const handleNextPhoto = (e) => {
    if (e) e.stopPropagation();
    if (photos.length === 0) return;
    setCurrentPhotoIndex((prev) => (prev + 1) % photos.length);
    setProgress(0);
  };

  const handlePrevPhoto = (e) => {
    if (e) e.stopPropagation();
    if (photos.length === 0) return;
    setCurrentPhotoIndex((prev) => (prev - 1 + photos.length) % photos.length);
    setProgress(0);
  };

  // Spawn Instagram-style floating emoji stream directly from the clicked button
  const triggerInstagramEmojiStream = (emoji, e) => {
    let originX = window.innerWidth / 2;
    let originY = window.innerHeight * 0.75;

    if (e && e.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      originX = rect.left + rect.width / 2;
      originY = rect.top;
    }

    const batchId = `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const count = 9; // Stream of 9 emojis like Instagram
    const newParticles = Array.from({ length: count }).map((_, i) => ({
      id: `${batchId}-${i}`,
      emoji,
      x: originX + (Math.random() - 0.5) * 16, // small natural jitter around button center
      y: originY,
      size: 26 + Math.floor(Math.random() * 18), // 26px - 44px
      delay: (i * 0.08).toFixed(2), // Staggered stream release
      duration: (1.9 + Math.random() * 0.4).toFixed(2),
      swayType: i % 2 === 0 ? 'igSwayRight' : 'igSwayLeft',
      swayAmount: 22 + Math.floor(Math.random() * 24), // 22px - 46px sway
    }));

    setFloatingParticles(prev => [...prev.slice(-36), ...newParticles]);

    // Clean up after animation finishes
    setTimeout(() => {
      setFloatingParticles(prev => prev.filter(p => !p.id.startsWith(batchId)));
    }, 2800);
  };

  const handleReact = async (emoji, e) => {
    if (!activeAlbum || reacting) return;
    
    // Immediately fire the Instagram-style stream from the clicked button
    triggerInstagramEmojiStream(emoji, e);

    setReacting(true);
    try {
      const res = await API.post(`/memories/${activeAlbum._id}/react`, { emoji });
      if (res.data && res.data.reactions) {
        setReactions(res.data.reactions);
      }
    } catch (err) {
      console.error('Failed to react:', err);
    } finally {
      setReacting(false);
    }
  };

  const handleDismiss = () => {
    setIsModalOpen(false);
  };

  const navigateToGallery = () => {
    setIsModalOpen(false);
    navigate('/employee/memories');
  };

  // Resolve media URLs
  const resolveImageUrl = (url) => {
    if (!url) return '/sample_memories/festival_rangoli_lamps.jpg';
    if (url.startsWith('data:') || url.startsWith('blob:')) return url;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('/sample_memories/')) return url;

    const backendUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const cleanApi = backendUrl.replace(/\/+$/, '');
    
    if (url.includes('/memories/') || url.includes('/uploads/')) {
      const filename = url.split('/').pop();
      return `${cleanApi}/memories/photo/${filename}`;
    }

    const baseUrl = cleanApi.replace(/\/api\/?$/, '');
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  // Only show the celebration badge & popup for the particular set date (today or active window)
  const isParticularDate = useMemo(() => {
    if (!activeAlbum) return false;
    const isToday = activeAlbum.eventDate === todayStr;
    const isWithinExpiry = activeAlbum.popupExpiresAt && new Date(activeAlbum.popupExpiresAt) >= new Date();
    return isToday || isWithinExpiry;
  }, [activeAlbum, todayStr]);

  if (!activeAlbum || !isParticularDate) return null;

  const reactionCounts = {};
  (reactions || []).forEach(r => {
    reactionCounts[r.emoji] = (reactionCounts[r.emoji] || 0) + 1;
  });

  const userReaction = (reactions || []).find(
    r => (r.user && user?._id && r.user.toString() === user._id.toString()) ||
         (r.employeeId && user?.employeeId && r.employeeId.toLowerCase() === user.employeeId.toLowerCase()) ||
         (r.userName && user?.name && r.userName.toLowerCase() === user.name.toLowerCase())
  )?.emoji;

  return (
    <>
      {/* Instagram-Style Floating Stream Animation Keyframes */}
      <style>{`
        @keyframes igSwayRight {
          0% {
            opacity: 0;
            transform: translate(-50%, 0) scale(0.3) rotate(0deg);
          }
          10% {
            opacity: 1;
            transform: translate(-50%, -25px) scale(1.35) rotate(10deg);
          }
          30% {
            opacity: 1;
            transform: translate(calc(-50% + var(--sway-px)), -110px) scale(1.1) rotate(4deg);
          }
          60% {
            opacity: 0.95;
            transform: translate(calc(-50% - var(--sway-px)), -230px) scale(1.05) rotate(-6deg);
          }
          85% {
            opacity: 0.7;
            transform: translate(calc(-50% + calc(var(--sway-px) * 0.6)), -350px) scale(0.95) rotate(4deg);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -440px) scale(0.8) rotate(0deg);
          }
        }

        @keyframes igSwayLeft {
          0% {
            opacity: 0;
            transform: translate(-50%, 0) scale(0.3) rotate(0deg);
          }
          10% {
            opacity: 1;
            transform: translate(-50%, -25px) scale(1.35) rotate(-10deg);
          }
          30% {
            opacity: 1;
            transform: translate(calc(-50% - var(--sway-px)), -110px) scale(1.1) rotate(-4deg);
          }
          60% {
            opacity: 0.95;
            transform: translate(calc(-50% + var(--sway-px)), -230px) scale(1.05) rotate(6deg);
          }
          85% {
            opacity: 0.7;
            transform: translate(calc(-50% - calc(var(--sway-px) * 0.6)), -350px) scale(0.95) rotate(-4deg);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -440px) scale(0.8) rotate(0deg);
          }
        }
      `}</style>

      {/* Floating Instagram-Style Emojis Container */}
      {floatingParticles.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
          {floatingParticles.map((p) => (
            <span
              key={p.id}
              className="fixed select-none drop-shadow-md pointer-events-none"
              style={{
                left: `${p.x}px`,
                top: `${p.y}px`,
                fontSize: `${p.size}px`,
                '--sway-px': `${p.swayAmount}px`,
                animation: `${p.swayType} ${p.duration}s cubic-bezier(0.25, 1, 0.5, 1) ${p.delay}s forwards`,
                willChange: 'transform, opacity',
              }}
            >
              {p.emoji}
            </span>
          ))}
        </div>
      )}

      {/* Top View Story Ribbon / Badge (Shown for Particular Set Date Only) */}
      {!badgeDismissed && (
        <div className="w-full bg-rose-50/95 border-b border-rose-200/90 px-4 py-2 flex items-center justify-between gap-3 text-slate-800 transition-all select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#DC2C2B] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#DC2C2B]"></span>
            </span>
            <span className="text-xs font-bold text-[#DC2C2B] bg-white border border-rose-200 px-2.5 py-0.5 rounded-full shrink-0 shadow-2xs">
              🪔 {activeAlbum.festivalName || 'Celebration'}
            </span>
            <p className="text-xs font-semibold text-slate-800 truncate">
              {activeAlbum.title}
              <span className="hidden sm:inline font-normal text-slate-500 ml-1.5">• {activeAlbum.eventDate}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(true);
                setIsPaused(false);
              }}
              className="bg-[#DC2C2B] hover:bg-[#b82221] text-white text-xs font-bold px-3.5 py-1.5 rounded-full shadow-xs flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>View Story</span>
            </button>

            <button
              type="button"
              onClick={() => setBadgeDismissed(true)}
              className="w-6 h-6 rounded-full text-slate-400 hover:text-slate-700 hover:bg-rose-100/70 flex items-center justify-center transition-colors cursor-pointer"
              title="Dismiss Ribbon"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Pop-up Modal Backdrop (Light Theme, shown when isModalOpen is true) */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-in fade-in duration-200"
          onClick={handleDismiss}
        >
        {/* Light Theme Modal Card */}
        <div 
          className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden p-6 sm:p-8 flex flex-col gap-4 text-slate-800"
          onClick={(e) => e.stopPropagation()}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          {/* Header Row */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 rounded-full bg-rose-50 text-[#DC2C2B] text-xs font-bold border border-rose-200 flex items-center gap-1.5 shrink-0">
                <span>🪔</span>
                <span>{activeAlbum.festivalName || 'Celebration'}</span>
              </span>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight line-clamp-1">
                  {activeAlbum.title}
                </h2>
                <p className="text-[11px] text-slate-500 font-medium">
                  {activeAlbum.eventDate} • THE SM GROUPS
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {photos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setIsPaused(p => !p)}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer border border-slate-200"
                  title={isPaused ? "Play" : "Pause"}
                >
                  {isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
                </button>
              )}
              <button
                type="button"
                onClick={handleDismiss}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer border border-slate-200"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Hairline Progress Track */}
          {photos.length > 1 && (
            <div className="flex items-center gap-1.5 w-full">
              {photos.map((_, idx) => (
                <div 
                  key={idx} 
                  className="flex-1 h-1.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden cursor-pointer"
                  onClick={() => {
                    setCurrentPhotoIndex(idx);
                    setProgress(0);
                  }}
                >
                  <div 
                    className="h-full bg-[#DC2C2B] transition-all duration-75"
                    style={{
                      width: idx < currentPhotoIndex 
                        ? '100%' 
                        : idx === currentPhotoIndex 
                        ? `${progress}%` 
                        : '0%'
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Photo Showcase Stage: Optimized for both Portrait and Landscape Photos */}
          <div className="relative w-full h-[360px] sm:h-[420px] md:h-[460px] bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-inner flex items-center justify-center group">
            {currentPhoto && (
              <>
                {/* Ambient dynamic blur backdrop */}
                <div
                  className="absolute inset-0 bg-cover bg-center filter blur-2xl opacity-40 scale-125 pointer-events-none transition-all duration-700"
                  style={{ backgroundImage: `url(${resolveImageUrl(currentPhoto.url)})` }}
                />

                {/* Main Image: fully framed with object-contain so portrait images are 100% visible */}
                <img
                  src={resolveImageUrl(currentPhoto.url)}
                  alt={currentPhoto.caption || activeAlbum.title}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/sample_memories/festival_rangoli_lamps.jpg';
                  }}
                  className="relative z-10 max-h-full max-w-full w-auto h-auto object-contain drop-shadow-2xl rounded-xl transition-transform duration-300 group-hover:scale-[1.01]"
                />
              </>
            )}

            {/* Left / Right Chevron Controls */}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={handlePrevPhoto}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-xl flex items-center justify-center transition-all cursor-pointer border border-slate-200 active:scale-95"
                  title="Previous"
                >
                  <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
                </button>
                <button
                  type="button"
                  onClick={handleNextPhoto}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-xl flex items-center justify-center transition-all cursor-pointer border border-slate-200 active:scale-95"
                  title="Next"
                >
                  <ChevronRight className="w-5 h-5 stroke-[2.5]" />
                </button>
              </>
            )}

            {/* Photo Index Counter Pill */}
            <div className="absolute top-3 right-3 z-20 bg-slate-900/80 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-bold text-white border border-white/20 shadow-md">
              {currentPhotoIndex + 1} / {photos.length}
            </div>

            {/* Bottom Photo Caption */}
            {currentPhoto?.caption && (
              <div className="absolute bottom-3 left-3 right-3">
                <p className="inline-block text-xs text-white font-medium px-4 py-1.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/20 max-w-full truncate shadow-md">
                  {currentPhoto.caption}
                </p>
              </div>
            )}
          </div>

          {/* Bottom Row: Reaction Capsule & Gallery Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            {/* Tapback Reaction Capsule */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 w-fit">
              {REACTION_EMOJIS.map((emoji) => {
                const count = reactionCounts[emoji] || 0;
                const isSelected = userReaction === emoji;
                return (
                  <button
                    type="button"
                    key={emoji}
                    onClick={(e) => handleReact(emoji, e)}
                    disabled={reacting}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer active:scale-125 ${
                      isSelected
                        ? 'bg-white text-[#DC2C2B] shadow-sm border border-slate-200 scale-105'
                        : 'hover:bg-white text-slate-700 hover:text-slate-950'
                    }`}
                    title={`React ${emoji}`}
                  >
                    <span className="text-sm">{emoji}</span>
                    {count > 0 && <span className="font-mono text-xs">{count}</span>}
                  </button>
                );
              })}
            </div>

            {/* Required Button CTA: Gallery */}
            <button
              type="button"
              onClick={navigateToGallery}
              className="bg-[#DC2C2B] hover:bg-[#b82221] text-white font-bold text-xs sm:text-sm px-6 py-2.5 rounded-full shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 shrink-0"
            >
              <span>Gallery</span>
              <span aria-hidden="true">&rarr;</span>
            </button>
          </div>
        </div>
      </div>
      )}
    </>
  );
};

export default FestivalCelebrationPopup;
