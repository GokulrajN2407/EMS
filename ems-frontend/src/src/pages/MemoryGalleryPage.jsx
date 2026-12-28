import React, { useState, useEffect, useContext, useMemo } from 'react';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import { 
  Sparkles, 
  Plus, 
  Search, 
  Calendar, 
  Image as ImageIcon, 
  PartyPopper, 
  Heart, 
  Flame, 
  Trash2, 
  Filter, 
  RefreshCw,
  ExternalLink,
  Eye,
  CheckCircle2,
  Clock,
  Pin,
  Play,
  Layers,
  Camera
} from 'lucide-react';
import CreateAlbumModal from '../components/CreateAlbumModal';
import AlbumLightboxModal from '../components/AlbumLightboxModal';

const FESTIVAL_FILTERS = [
  'All',
  'Ayudha Pooja',
  'Diwali',
  'Pongal',
  'Tamil New Year',
  'Christmas',
  'New Year',
  'Annual Day',
  'Team Outing'
];

const MemoryGalleryPage = () => {
  const { user } = useContext(AuthContext);
  const isAdmin = user?.role === 'admin';

  const [albums, setAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFestival, setSelectedFestival] = useState('All');
  const [selectedYear, setSelectedYear] = useState('All');

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // Fetch all memory albums
  const fetchAlbums = async () => {
    try {
      setLoading(true);
      const params = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (selectedFestival !== 'All') params.festival = selectedFestival;
      if (selectedYear !== 'All') params.year = selectedYear;

      const res = await API.get('/memories', {
        params,
        headers: { 'x-skip-cache': 'true' }
      });
      const list = Array.isArray(res.data) ? res.data : (res.data?.albums || []);
      setAlbums(list);
    } catch (err) {
      console.error('Failed to fetch albums:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlbums();
  }, [selectedFestival, selectedYear]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchAlbums();
  };

  const handleOpenLightbox = (album) => {
    setSelectedAlbum(album);
    setIsLightboxOpen(true);
  };

  const handleDeleteAlbum = async (e, albumId) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this celebration album? All photos inside will be removed.')) {
      return;
    }

    try {
      setDeletingId(albumId);
      await API.delete(`/memories/${albumId}`);
      setAlbums(prev => prev.filter(a => a._id !== albumId));
      if (selectedAlbum?._id === albumId) {
        setIsLightboxOpen(false);
        setSelectedAlbum(null);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete album');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeletePhotoFromAlbum = async (albumId, photoId) => {
    if (!window.confirm('Delete this photo from the album?')) return;
    try {
      const res = await API.delete(`/memories/${albumId}/photos/${photoId}`);
      if (res.data) {
        setAlbums(prev => prev.map(a => (a._id === albumId ? res.data : a)));
        setSelectedAlbum(res.data);
      }
    } catch (err) {
      alert('Failed to delete photo');
    }
  };

  const resolveImageUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('data:') || url.startsWith('blob:')) return url;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('/sample_memories/')) return url;

    // Route uploaded memory photos through API streaming endpoint for reliable display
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

  const availableYears = useMemo(() => {
    const years = new Set();
    albums.forEach(a => {
      if (a.eventDate) {
        const y = a.eventDate.split('-')[0];
        if (y) years.add(y);
      }
    });
    return Array.from(years).sort().reverse();
  }, [albums]);

  const totalPhotosCount = useMemo(() => {
    return albums.reduce((acc, curr) => acc + (curr.photos?.length || 0), 0);
  }, [albums]);

  // Active popup album (within 2 days window)
  const activeSpotlightAlbum = useMemo(() => {
    return albums.find(a => a.showPopup && a.popupExpiresAt && new Date(a.popupExpiresAt) > new Date());
  }, [albums]);

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-20 select-none">
      
      {/* 1. Curated Exhibition Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pt-2">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#DC2C2B]" />
            <span className="text-[11px] font-bold text-[#DC2C2B] uppercase tracking-[0.25em]">
              Company Archive
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-950 tracking-tight">
            Memories & Celebrations
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-normal max-w-xl leading-relaxed">
            A visual chronicle of office festivals, pooja traditions, outings, and milestone moments across THE SM GROUPS.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-100 border border-slate-200/80 text-slate-700 text-xs font-semibold">
            <span className="text-slate-950 font-bold">{albums.length}</span> Albums
            <span className="text-slate-300">•</span>
            <span className="text-slate-950 font-bold">{totalPhotosCount}</span> Photographs
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="bg-[#DC2C2B] hover:bg-[#b82221] text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-full shadow-md shadow-[#DC2C2B]/20 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add Album</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Editorial Featured Story Hero (Active 2-Day Celebration) */}
      {activeSpotlightAlbum && (
        <div 
          onClick={() => handleOpenLightbox(activeSpotlightAlbum)}
          className="relative overflow-hidden rounded-3xl bg-slate-950 text-white min-h-[260px] sm:min-h-[320px] flex items-end p-6 sm:p-10 cursor-pointer group shadow-xl border border-slate-800 transition-all duration-300"
        >
          {/* Cover Photo */}
          {activeSpotlightAlbum.coverImage || activeSpotlightAlbum.photos?.[0]?.url ? (
            <div 
              className="absolute inset-0 bg-cover bg-center transition-transform duration-700 ease-out group-hover:scale-105"
              style={{ backgroundImage: `url(${resolveImageUrl(activeSpotlightAlbum.coverImage || activeSpotlightAlbum.photos[0].url)})` }}
            />
          ) : null}

          {/* Solid Dark Tint (Zero Gradients) */}
          <div className="absolute inset-0 bg-black/60 pointer-events-none" />

          {/* Hero Content */}
          <div className="relative z-10 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] font-semibold text-white bg-white/20 backdrop-blur-md px-3 py-1 rounded-full border border-white/20">
                  {activeSpotlightAlbum.festivalName || 'Celebration'}
                </span>
                <span className="text-xs text-white/80 font-normal">
                  {activeSpotlightAlbum.eventDate} • Active Celebration
                </span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                {activeSpotlightAlbum.title}
              </h2>
              {activeSpotlightAlbum.description && (
                <p className="text-xs sm:text-sm text-white/80 line-clamp-2 leading-relaxed font-normal">
                  {activeSpotlightAlbum.description}
                </p>
              )}
            </div>

            <div className="shrink-0 self-start sm:self-end">
              <button
                type="button"
                className="bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs px-5 py-3 rounded-full shadow-lg transition-all flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <Play className="w-4 h-4 fill-current text-slate-900" />
                <span>Watch Story ({activeSpotlightAlbum.photos?.length || 0} Photos)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Refined Exhibition Filter & Search Capsule */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        {/* Festival Segment Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {FESTIVAL_FILTERS.map((fest) => {
            const isSelected = selectedFestival === fest;
            return (
              <button
                type="button"
                key={fest}
                onClick={() => setSelectedFestival(fest)}
                className={`text-xs font-semibold px-4 py-2 rounded-full transition-all cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-slate-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100 bg-transparent'
                }`}
              >
                {fest}
              </button>
            );
          })}
        </div>

        {/* Search & Year Select */}
        <div className="flex items-center gap-2.5 w-full lg:w-auto shrink-0">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 lg:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search albums..."
              className="w-full text-xs font-medium pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-full focus:outline-none focus:border-slate-400 shadow-2xs transition-colors"
            />
          </form>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="bg-white border border-slate-200 rounded-full px-3.5 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-slate-400 shadow-2xs cursor-pointer"
          >
            <option value="All">All Years</option>
            {availableYears.map(yr => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 4. Media-Centric Luxury Photo Album Exhibition Grid */}
      {loading ? (
        <div className="p-20 text-center text-slate-400 space-y-3">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-slate-600" />
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading Gallery...</p>
        </div>
      ) : albums.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-16 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <Camera className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-bold text-slate-900">No Albums Found</h3>
            <p className="text-xs text-slate-500 font-normal leading-relaxed">
              {isAdmin
                ? "Upload the first celebration album to start building the company memory archive."
                : "No celebration albums are available for this filter."}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="bg-[#DC2C2B] hover:bg-[#b82221] text-white text-xs px-5 py-2.5 rounded-full font-bold inline-flex items-center gap-2 shadow-md shadow-[#DC2C2B]/20 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Album</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {albums.map((album) => {
            const photosCount = album.photos?.length || 0;
            const cover = album.coverImage || (album.photos && album.photos[0]?.url) || '';
            const isPopupActive = album.showPopup && album.popupExpiresAt && new Date(album.popupExpiresAt) > new Date();

            return (
              <div
                key={album._id}
                onClick={() => handleOpenLightbox(album)}
                className="group relative cursor-pointer select-none rounded-3xl overflow-hidden shadow-sm hover:shadow-2xl transition-all duration-500 aspect-[16/11] bg-slate-950 flex flex-col justify-between p-5 border border-slate-200/50 hover:border-slate-400/80"
              >
                {/* Background Photo with Silk Zoom */}
                {cover ? (
                  <img
                    src={resolveImageUrl(cover)}
                    alt={album.title}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/sample_memories/festival_rangoli_lamps.jpg';
                    }}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-108"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-slate-600 bg-slate-900">
                    <ImageIcon className="w-10 h-10" />
                  </div>
                )}

                {/* Solid Media Protection Dark Tint (Zero Gradients) */}
                <div className="absolute inset-0 bg-black/55 group-hover:bg-black/45 transition-colors duration-300 pointer-events-none" />

                {/* Top Overlay Badge Bar */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-white bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/15 shadow-sm">
                    {album.festivalName || 'Celebration'}
                  </span>

                  <div className="flex items-center gap-2">
                    {isPopupActive && (
                      <span className="text-[10px] font-bold text-white bg-[#DC2C2B] px-2.5 py-0.5 rounded-full shadow-sm">
                        Featured
                      </span>
                    )}

                    <span className="text-[11px] font-medium text-white/95 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/15 flex items-center gap-1.5 shadow-sm">
                      <Camera className="w-3 h-3 text-white/80" />
                      <span>{photosCount}</span>
                    </span>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteAlbum(e, album._id)}
                        disabled={deletingId === album._id}
                        className="p-1.5 rounded-full bg-black/60 hover:bg-rose-600 text-white/80 hover:text-white transition-colors cursor-pointer border border-white/15 backdrop-blur-md"
                        title="Delete Album"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Bottom Overlay Title & Social Tapbacks */}
                <div className="relative z-10 space-y-2 mt-auto">
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-medium text-white/70 block">
                      {album.eventDate}
                    </span>
                    <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight leading-snug group-hover:text-white transition-colors drop-shadow-sm">
                      {album.title}
                    </h3>
                    {album.description && (
                      <p className="text-xs text-white/80 line-clamp-1 font-normal leading-relaxed">
                        {album.description}
                      </p>
                    )}
                  </div>

                  {/* Micro Reactions Tapback Bar */}
                  <div className="pt-2 flex items-center justify-between border-t border-white/15 text-xs text-white/90">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {album.reactions?.length ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-black/60 backdrop-blur-md px-2.5 py-0.5 rounded-full border border-white/15">
                          <span>❤️</span>
                          <span>{album.reactions.length}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-white/60">0 reactions</span>
                      )}
                    </div>

                    <span className="text-[11px] font-semibold text-white/90 group-hover:text-white flex items-center gap-1 transition-transform group-hover:translate-x-0.5">
                      <span>Explore</span>
                      <span aria-hidden="true">&rarr;</span>
                    </span>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* 5. Modals */}
      <CreateAlbumModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onAlbumCreated={(newAlbum) => {
          setAlbums(prev => [newAlbum, ...prev]);
        }}
      />

      <AlbumLightboxModal
        album={selectedAlbum}
        isOpen={isLightboxOpen}
        onClose={() => {
          setIsLightboxOpen(false);
          setSelectedAlbum(null);
        }}
        currentUser={user}
        onAlbumUpdated={(updated) => {
          setAlbums(prev => prev.map(a => (a._id === updated._id ? updated : a)));
          setSelectedAlbum(updated);
        }}
        onDeletePhoto={handleDeletePhotoFromAlbum}
      />

    </div>
  );
};

export default MemoryGalleryPage;
