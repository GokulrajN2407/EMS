import React, { useState, useEffect, useMemo, useRef } from 'react';
import API from '../services/api';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Download, 
  Trash2,
  Image as ImageIcon,
  Plus,
  Upload,
  Loader2
} from 'lucide-react';

const REACTION_EMOJIS = ['❤️', '🎉', '👏', '🔥', '✨'];

/**
 * AlbumLightboxModal
 * Light Theme Story & Photo Viewer Modal with Instagram-Style Floating Reactions
 */
const AlbumLightboxModal = ({
  album,
  isOpen,
  onClose,
  currentUser,
  onAlbumUpdated,
  onDeletePhoto
}) => {
  const addPhotosInputRef = useRef(null);
  const [isUploadingMore, setIsUploadingMore] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [reactions, setReactions] = useState([]);
  const [reacting, setReacting] = useState(false);
  const [floatingParticles, setFloatingParticles] = useState([]);

  useEffect(() => {
    if (album) {
      setPhotoIndex(0);
      setReactions(album.reactions || []);
    }
  }, [album]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') {
        setPhotoIndex(prev => (prev === 0 ? (album?.photos?.length ? album.photos.length - 1 : 0) : prev - 1));
      }
      if (e.key === 'ArrowRight') {
        setPhotoIndex(prev => (album?.photos?.length ? (prev + 1) % album.photos.length : 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, album?.photos?.length]);

  const reactionCounts = useMemo(() => {
    const counts = {};
    (reactions || []).forEach(r => {
      counts[r.emoji] = (counts[r.emoji] || 0) + 1;
    });
    return counts;
  }, [reactions]);

  const userReaction = useMemo(() => {
    return (reactions || []).find(
      r => (r.user && currentUser?._id && r.user.toString() === currentUser._id.toString()) ||
           (r.employeeId && currentUser?.employeeId && r.employeeId.toLowerCase() === currentUser.employeeId.toLowerCase()) ||
           (r.userName && currentUser?.name && r.userName.toLowerCase() === currentUser.name.toLowerCase())
    )?.emoji;
  }, [reactions, currentUser]);

  const isAdmin = currentUser?.role === 'admin';

  if (!isOpen || !album) return null;

  const photos = album.photos || [];
  const currentPhoto = photos[photoIndex] || null;

  const handlePrev = (e) => {
    if (e) e.stopPropagation();
    if (photos.length <= 1) return;
    setPhotoIndex(prev => (prev === 0 ? photos.length - 1 : prev - 1));
  };

  const handleNext = (e) => {
    if (e) e.stopPropagation();
    if (photos.length <= 1) return;
    setPhotoIndex(prev => (prev === photos.length - 1 ? 0 : prev + 1));
  };

  // Instagram-style floating reaction stream originating directly from the clicked button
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
      x: originX + (Math.random() - 0.5) * 16, // small natural jitter
      y: originY,
      size: 26 + Math.floor(Math.random() * 18), // 26px - 44px
      delay: (i * 0.08).toFixed(2), // Staggered stream release
      duration: (1.9 + Math.random() * 0.4).toFixed(2),
      swayType: i % 2 === 0 ? 'igSwayRight' : 'igSwayLeft',
      swayAmount: 22 + Math.floor(Math.random() * 24), // 22px - 46px sway
    }));

    setFloatingParticles(prev => [...prev.slice(-36), ...newParticles]);

    setTimeout(() => {
      setFloatingParticles(prev => prev.filter(p => !p.id.startsWith(batchId)));
    }, 2800);
  };

  const handleReact = async (emoji, e) => {
    if (reacting) return;
    
    // Launch Instagram stream immediately
    triggerInstagramEmojiStream(emoji, e);

    try {
      setReacting(true);
      const res = await API.post(`/memories/${album._id}/react`, { emoji });
      if (res.data?.reactions) {
        setReactions(res.data.reactions);
        if (onAlbumUpdated) {
          onAlbumUpdated({ ...album, reactions: res.data.reactions });
        }
      }
    } catch (err) {
      console.warn('Reaction error:', err.message);
    } finally {
      setReacting(false);
    }
  };

  const resolveImageUrl = (url) => {
    if (!url) return album?.coverImage || '';
    if (url.startsWith('data:') || url.startsWith('blob:')) return url;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('/sample_memories/')) return url;

    const isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const backendUrl = import.meta.env.VITE_API_URL || (isLocal ? 'http://localhost:5006/api' : 'https://api.thesmgroups.com/api');
    const cleanApi = backendUrl.replace(/\/+$/, '');
    
    if (url.includes('/memories/') || url.includes('/uploads/')) {
      const filename = url.split('/').pop();
      return `${cleanApi}/memories/photo/${filename}`;
    }

    const baseUrl = cleanApi.replace(/\/api\/?$/, '');
    return `${baseUrl}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const handleUploadMorePhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !album?._id) return;

    try {
      setIsUploadingMore(true);

      // Convert to Base64 data URLs as bulletproof backup payload
      const base64List = await Promise.all(
        files.map(file => {
          return new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = (ev) => {
              const img = new Image();
              img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                const maxDim = 1400;
                if (width > maxDim) {
                  height = Math.round((height * maxDim) / width);
                  width = maxDim;
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                resolve({
                  url: canvas.toDataURL('image/jpeg', 0.8),
                  caption: file.name.replace(/\.[^/.]+$/, '')
                });
              };
              img.onerror = () => resolve({ url: ev.target.result, caption: file.name });
              img.src = ev.target.result;
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          });
        })
      );

      const validB64 = base64List.filter(Boolean);

      let res = null;
      try {
        const formData = new FormData();
        if (validB64.length > 0) formData.append('photosJson', JSON.stringify(validB64));
        files.forEach(file => formData.append('photos', file));

        res = await API.post(`/memories/${album._id}/photos`, formData, {
          headers: { 'x-skip-cache': 'true' }
        });
      } catch (postErr) {
        // Fallback to JSON payload
        res = await API.post(`/memories/${album._id}/photos`, {
          photosJson: validB64
        }, {
          headers: { 'Content-Type': 'application/json', 'x-skip-cache': 'true' }
        });
      }

      if (res?.data) {
        if (onAlbumUpdated) onAlbumUpdated(res.data);
      }
    } catch (err) {
      console.error('Failed to add photos to album:', err);
      alert('Failed to upload photos to this album: ' + (err.response?.data?.message || err.message));
    } finally {
      setIsUploadingMore(false);
      if (addPhotosInputRef.current) addPhotosInputRef.current.value = '';
    }
  };

  const handleDownload = async (url, filename) => {
    try {
      const fullUrl = resolveImageUrl(url);
      const res = await fetch(fullUrl);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename || `celebration_photo_${Date.now()}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(resolveImageUrl(url), '_blank');
    }
  };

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

      {/* Light Theme Modal Dialog */}
      <div 
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
      >
        <div 
          className="bg-white text-slate-800 rounded-3xl max-w-5xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Bar */}
          <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 truncate">
              <span className="text-xs font-bold text-[#DC2C2B] bg-rose-50 border border-rose-200 px-3 py-1 rounded-full shrink-0 flex items-center gap-1.5">
                <span>🪔</span>
                <span>{album.festivalName || 'Celebration'}</span>
              </span>
              <div className="truncate">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                  {album.title}
                </h3>
              </div>
              <span className="hidden sm:inline text-xs text-slate-500 font-medium shrink-0">
                • {album.eventDate} ({photos.length} photos)
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && (
                <>
                  <input 
                    type="file" 
                    ref={addPhotosInputRef} 
                    multiple 
                    accept="image/*" 
                    onChange={handleUploadMorePhotos} 
                    className="hidden" 
                  />
                  <button
                    type="button"
                    onClick={() => addPhotosInputRef.current?.click()}
                    disabled={isUploadingMore}
                    className="text-xs font-bold text-white bg-[#DC2C2B] hover:bg-[#b82221] px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                    title="Add More Photos to Album"
                  >
                    {isUploadingMore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 stroke-[3]" />
                        <span>Add Photos</span>
                      </>
                    )}
                  </button>
                </>
              )}

              {currentPhoto && (
                <button
                  type="button"
                  onClick={() => handleDownload(currentPhoto.url, `${album.title}_photo_${photoIndex + 1}.jpg`)}
                  className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors cursor-pointer border border-slate-200"
                  title="Download Photo"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer border border-slate-200"
                title="Close (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Photo Viewport */}
          <div className="flex-1 bg-slate-950 flex items-center justify-center relative p-3 sm:p-5 min-h-[340px] max-h-[65vh] select-none overflow-hidden">
            {currentPhoto ? (
              <>
                {/* Ambient dynamic blur backdrop */}
                <div
                  className="absolute inset-0 bg-cover bg-center filter blur-2xl opacity-35 scale-125 pointer-events-none transition-all duration-700"
                  style={{ backgroundImage: `url(${resolveImageUrl(currentPhoto.url)})` }}
                />

                <div className="relative z-10 w-full h-full flex items-center justify-center max-h-[62vh]">
                  <img
                    src={resolveImageUrl(currentPhoto.url)}
                    alt={currentPhoto.caption || album.title}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      if (album?.coverImage) e.currentTarget.src = album.coverImage;
                    }}
                    className="max-h-[62vh] max-w-full w-auto h-auto object-contain rounded-xl shadow-2xl transition-transform duration-300"
                  />

                  {/* Prev Button */}
                  {photos.length > 1 && (
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-800 border border-slate-200 flex items-center justify-center shadow-lg transition-all active:scale-95 cursor-pointer"
                      title="Previous Photo (Left Arrow)"
                    >
                      <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  )}

                  {/* Next Button */}
                  {photos.length > 1 && (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-800 border border-slate-200 flex items-center justify-center shadow-lg transition-all active:scale-95 cursor-pointer"
                      title="Next Photo (Right Arrow)"
                    >
                      <ChevronRight className="w-5 h-5 stroke-[2.5]" />
                    </button>
                  )}

                  {/* Counter Badge */}
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-slate-900/80 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1 rounded-full border border-white/20 shadow-md">
                    {photoIndex + 1} / {photos.length}
                  </div>

                  {/* Admin delete this photo */}
                  {isAdmin && onDeletePhoto && (
                    <button
                      type="button"
                      onClick={() => onDeletePhoto(album._id, currentPhoto._id)}
                      className="absolute top-2 right-2 p-2 rounded-full bg-white/90 hover:bg-rose-600 text-slate-700 hover:text-white shadow-md transition-colors cursor-pointer border border-slate-200"
                      title="Delete this photo from album"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-slate-400">
                <ImageIcon className="w-10 h-10 mx-auto text-slate-500 mb-2" />
                <p className="text-xs">No photos available</p>
              </div>
            )}
          </div>

          {/* Thumbnail Selector Strip */}
          {photos.length > 1 && (
            <div className="bg-slate-50 px-5 py-3 overflow-x-auto flex items-center justify-center gap-2 border-t border-slate-200 shrink-0 scrollbar-none">
              {photos.map((photo, idx) => (
                <button
                  type="button"
                  key={photo._id || idx}
                  onClick={() => setPhotoIndex(idx)}
                  className={`h-12 w-16 sm:h-12 sm:w-18 rounded-lg overflow-hidden shrink-0 border transition-all cursor-pointer ${
                    idx === photoIndex
                      ? 'border-[#DC2C2B] ring-2 ring-[#DC2C2B]/30 scale-105 opacity-100 shadow-md'
                      : 'border-slate-200 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={resolveImageUrl(photo.url)}
                    alt={`Thumbnail ${idx + 1}`}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      if (album?.coverImage) e.currentTarget.src = album.coverImage;
                    }}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Footer Bar: Reactions & Description */}
          <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="flex-1 min-w-0">
              {currentPhoto?.caption ? (
                <p className="text-xs text-slate-700 font-medium truncate">
                  {currentPhoto.caption}
                </p>
              ) : album.description ? (
                <p className="text-xs text-slate-500 font-normal truncate">
                  {album.description}
                </p>
              ) : null}
            </div>

            {/* Emoji Reactions Tapbacks */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 w-fit shrink-0">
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
          </div>

        </div>
      </div>
    </>
  );
};

export default AlbumLightboxModal;
