import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import { 
  X, 
  Flame, 
  Image as ImageIcon, 
  Video as VideoIcon, 
  UploadCloud, 
  Trash2, 
  Play, 
  Check, 
  Loader2, 
  Eye, 
  Plus, 
  Search, 
  Film, 
  Layers, 
  AlertCircle,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Download,
  Send,
  FileText,
  CheckCircle2
} from 'lucide-react';
import { 
  getStoveAssetUrl, 
  triggerMediaDownload, 
  generateStoveWhatsAppUrl 
} from '../utils/stoveMediaUtils';

const StoveMediaManagerModal = ({ isOpen, onClose, initialStoveId = null }) => {
  const [stoves, setStoves] = useState([]);
  const [selectedStove, setSelectedStove] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState('all'); // 'all' | 'stoves' | 'dosa'
  const [activeTab, setActiveTab] = useState('images'); // 'images' | 'videos' | 'catalogue'

  // Upload states
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingVideos, setUploadingVideos] = useState(false);
  const [uploadingCatalogue, setUploadingCatalogue] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null); // { active: bool, type: string, title: string, percent: number, status: string }
  const [actionSuccess, setActionSuccess] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  // Master Catalogue state
  const [catalogue, setCatalogue] = useState(null);

  // Lightbox / Video player modal
  const [previewMedia, setPreviewMedia] = useState(null); // { type: 'image' | 'video', url, title }

  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const catalogueInputRef = useRef(null);

  // Fetch all stoves and master catalogue
  const fetchStovesAndCatalogue = async (selectId = null) => {
    try {
      setLoading(true);
      setError(null);
      const [stovesRes, catRes] = await Promise.all([
        API.get('/stoves'),
        API.get('/stoves/catalogue').catch(() => ({ data: { exists: false } }))
      ]);

      const list = stovesRes.data?.stoves || [];
      setStoves(list);

      if (catRes.data?.exists) {
        setCatalogue(catRes.data.catalogue);
      } else {
        setCatalogue(null);
      }

      if (selectId) {
        const found = list.find(s => s._id === selectId || s.productId === selectId);
        setSelectedStove(found || list[0] || null);
      } else if (selectedStove) {
        const updated = list.find(s => s._id === selectedStove._id);
        setSelectedStove(updated || list[0] || null);
      } else if (list.length > 0) {
        setSelectedStove(list[0]);
      }
    } catch (err) {
      console.error('Fetch Stoves Error:', err);
      setError(err.response?.data?.message || 'Failed to load stove catalogue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchStovesAndCatalogue(initialStoveId);
      setActionSuccess(null);
    }
  }, [isOpen, initialStoveId]);

  // Filtered stoves by search and category
  const stoveCount = stoves.filter(s => s.modelCode?.startsWith('M') || (s.category || '').toLowerCase().includes('stove')).length;
  const dosaCount = stoves.length - stoveCount;

  const filteredStoves = stoves.filter(s => {
    const isStove = s.modelCode?.startsWith('M') || (s.category || '').toLowerCase().includes('stove');
    if (selectedCategoryTab === 'stoves' && !isStove) return false;
    if (selectedCategoryTab === 'dosa' && isStove) return false;

    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      (s.modelCode && s.modelCode.toLowerCase().includes(q)) ||
      (s.shortName && s.shortName.toLowerCase().includes(q)) ||
      (s.category && s.category.toLowerCase().includes(q))
    );
  });

  // Process image files (from input or dropzone)
  const processImageFiles = async (filesList) => {
    const files = Array.from(filesList || []).filter(f => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|jfif|heic|bmp)$/i.test(f.name));
    if (files.length === 0) {
      setError('Please select or drop valid image files (JPG, PNG, WebP).');
      return;
    }
    if (!selectedStove) return;

    const formData = new FormData();
    files.forEach(file => formData.append('images', file));

    try {
      setUploadingImages(true);
      setError(null);
      setUploadProgress({
        active: true,
        type: 'images',
        title: `Uploading ${files.length} Photo${files.length > 1 ? 's' : ''} for ${selectedStove.shortName || selectedStove.name}`,
        percent: 0,
        status: 'Starting upload...'
      });

      const res = await API.post(`/stoves/${selectedStove._id}/images`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.min(99, Math.round((progressEvent.loaded * 100) / progressEvent.total));
            setUploadProgress({
              active: true,
              type: 'images',
              title: `Uploading ${files.length} Photo${files.length > 1 ? 's' : ''} for ${selectedStove.shortName || selectedStove.name}`,
              percent,
              status: percent >= 99 ? 'Optimizing & compressing to WebP on server disk...' : `Uploading (${percent}%)`
            });
          }
        }
      });

      if (res.data?.stove) {
        setSelectedStove(res.data.stove);
        setStoves(prev => prev.map(s => s._id === res.data.stove._id ? res.data.stove : s));
        setUploadProgress({
          active: false,
          type: 'images',
          title: `Upload Complete!`,
          percent: 100,
          status: `Successfully saved ${files.length} photo(s) to server disk!`
        });
        setActionSuccess(`Successfully uploaded & optimized ${files.length} photo(s) to WebP!`);
        setTimeout(() => {
          setUploadProgress(null);
          setActionSuccess(null);
        }, 3000);
      }
    } catch (err) {
      console.error('Upload Images Error:', err);
      setUploadProgress(null);
      setError(err.response?.data?.message || 'Failed to upload images.');
    } finally {
      setUploadingImages(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  // Process video files (from input or dropzone)
  const processVideoFiles = async (filesList) => {
    const files = Array.from(filesList || []).filter(f => f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi)$/i.test(f.name));
    if (files.length === 0) {
      setError('Please select or drop valid video files (MP4, WebM, MOV).');
      return;
    }
    if (!selectedStove) return;

    const formData = new FormData();
    files.forEach(file => formData.append('videos', file));

    try {
      setUploadingVideos(true);
      setError(null);
      setUploadProgress({
        active: true,
        type: 'videos',
        title: `Uploading ${files.length} Video${files.length > 1 ? 's' : ''} for ${selectedStove.shortName || selectedStove.name}`,
        percent: 0,
        status: 'Starting video upload...'
      });

      const res = await API.post(`/stoves/${selectedStove._id}/videos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.min(99, Math.round((progressEvent.loaded * 100) / progressEvent.total));
            setUploadProgress({
              active: true,
              type: 'videos',
              title: `Uploading ${files.length} Video${files.length > 1 ? 's' : ''} for ${selectedStove.shortName || selectedStove.name}`,
              percent,
              status: percent >= 99 ? 'Saving & indexing video stream on server disk...' : `Uploading (${percent}%)`
            });
          }
        }
      });

      if (res.data?.stove) {
        setSelectedStove(res.data.stove);
        setStoves(prev => prev.map(s => s._id === res.data.stove._id ? res.data.stove : s));
        setUploadProgress({
          active: false,
          type: 'videos',
          title: `Upload Complete!`,
          percent: 100,
          status: `Successfully saved ${files.length} video(s) to server disk!`
        });
        setActionSuccess(`Successfully uploaded ${files.length} video(s)!`);
        setTimeout(() => {
          setUploadProgress(null);
          setActionSuccess(null);
        }, 3000);
      }
    } catch (err) {
      console.error('Upload Videos Error:', err);
      setUploadProgress(null);
      setError(err.response?.data?.message || 'Failed to upload video files.');
    } finally {
      setUploadingVideos(false);
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  };

  // Process Master Catalogue PDF file
  const processCatalogueFile = async (file) => {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      setError('Please select a valid PDF file for the Master Product Catalogue.');
      return;
    }

    const formData = new FormData();
    formData.append('catalogue', file);

    try {
      setUploadingCatalogue(true);
      setError(null);
      setUploadProgress({
        active: true,
        type: 'catalogue',
        title: `Uploading Master Product Catalogue PDF (${file.name})`,
        percent: 0,
        status: 'Starting PDF upload...'
      });

      const res = await API.post('/stoves/catalogue', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percent = Math.min(99, Math.round((progressEvent.loaded * 100) / progressEvent.total));
            setUploadProgress({
              active: true,
              type: 'catalogue',
              title: `Uploading Master Product Catalogue PDF (${file.name})`,
              percent,
              status: percent >= 99 ? 'Saving PDF document to server disk...' : `Uploading (${percent}%)`
            });
          }
        }
      });
      if (res.data?.catalogue) {
        setCatalogue(res.data.catalogue);
        setUploadProgress({
          active: false,
          type: 'catalogue',
          title: `Catalogue Upload Complete!`,
          percent: 100,
          status: `Master Catalogue PDF saved to server disk successfully!`
        });
        setActionSuccess('Master Product Catalogue PDF uploaded successfully!');
        setTimeout(() => {
          setUploadProgress(null);
          setActionSuccess(null);
        }, 3000);
      }
    } catch (err) {
      console.error('Upload Catalogue Error:', err);
      setUploadProgress(null);
      setError(err.response?.data?.message || 'Failed to upload master catalogue PDF.');
    } finally {
      setUploadingCatalogue(false);
      if (catalogueInputRef.current) catalogueInputRef.current.value = '';
    }
  };

  // Drag and drop event handlers
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;

    if (activeTab === 'catalogue') {
      processCatalogueFile(files[0]);
    } else if (activeTab === 'images') {
      processImageFiles(files);
    } else {
      processVideoFiles(files);
    }
  };

  // Delete an image from server disk & DB
  const handleDeleteImage = async (imageId) => {
    if (!window.confirm('Are you sure you want to delete this image from the server?')) return;
    try {
      const res = await API.delete(`/stoves/${selectedStove._id}/images/${imageId}`);
      if (res.data?.stove) {
        setSelectedStove(res.data.stove);
        setStoves(prev => prev.map(s => s._id === res.data.stove._id ? res.data.stove : s));
        setActionSuccess('Image deleted from server disk.');
        setTimeout(() => setActionSuccess(null), 2500);
      }
    } catch (err) {
      console.error('Delete Image Error:', err);
      alert(err.response?.data?.message || 'Failed to delete image.');
    }
  };

  // Delete a video from server disk & DB
  const handleDeleteVideo = async (videoId) => {
    if (!window.confirm('Are you sure you want to delete this video from the server?')) return;
    try {
      const res = await API.delete(`/stoves/${selectedStove._id}/videos/${videoId}`);
      if (res.data?.stove) {
        setSelectedStove(res.data.stove);
        setStoves(prev => prev.map(s => s._id === res.data.stove._id ? res.data.stove : s));
        setActionSuccess('Video deleted from server disk.');
        setTimeout(() => setActionSuccess(null), 2500);
      }
    } catch (err) {
      console.error('Delete Video Error:', err);
      alert(err.response?.data?.message || 'Failed to delete video.');
    }
  };

  // Delete Master Catalogue PDF
  const handleDeleteCatalogue = async () => {
    if (!window.confirm('Are you sure you want to delete the Master Catalogue PDF?')) return;
    try {
      await API.delete('/stoves/catalogue');
      setCatalogue(null);
      setActionSuccess('Master Catalogue deleted successfully.');
      setTimeout(() => setActionSuccess(null), 2500);
    } catch (err) {
      console.error('Delete Catalogue Error:', err);
      alert('Failed to delete master catalogue.');
    }
  };

  // Open image lightbox viewer at specific index
  const openImageViewer = (index) => {
    if (!selectedStove?.images?.[index]) return;
    const img = selectedStove.images[index];
    setPreviewMedia({
      type: 'image',
      index,
      url: getStoveAssetUrl(img.url),
      title: img.originalName || `${selectedStove.name} - Photo ${index + 1}`
    });
  };

  const handlePrevImage = (e) => {
    if (e) e.stopPropagation();
    if (!selectedStove?.images?.length || previewMedia?.type !== 'image') return;
    const total = selectedStove.images.length;
    const prevIdx = (previewMedia.index - 1 + total) % total;
    const img = selectedStove.images[prevIdx];
    setPreviewMedia({
      type: 'image',
      index: prevIdx,
      url: getStoveAssetUrl(img.url),
      title: img.originalName || `${selectedStove.name} - Photo ${prevIdx + 1}`
    });
  };

  const handleNextImage = (e) => {
    if (e) e.stopPropagation();
    if (!selectedStove?.images?.length || previewMedia?.type !== 'image') return;
    const total = selectedStove.images.length;
    const nextIdx = (previewMedia.index + 1) % total;
    const img = selectedStove.images[nextIdx];
    setPreviewMedia({
      type: 'image',
      index: nextIdx,
      url: getStoveAssetUrl(img.url),
      title: img.originalName || `${selectedStove.name} - Photo ${nextIdx + 1}`
    });
  };

  // Keyboard navigation for image lightbox
  useEffect(() => {
    if (!previewMedia || previewMedia.type !== 'image') return;
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowLeft') handlePrevImage();
      if (e.key === 'ArrowRight') handleNextImage();
      if (e.key === 'Escape') setPreviewMedia(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewMedia, selectedStove]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-6xl my-auto overflow-hidden transition-all flex flex-col h-[92vh] max-h-[900px] text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/90 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#DC2C2B]/10 text-[#DC2C2B] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">Stove Media & Catalogue Manager</h2>
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-200/80 px-2 py-0.5 rounded-full">
                  15 Models + Master PDF
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Upload photos, videos, and master catalogue PDF. Files are stored on disk with zero DB bloat.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Real-time Upload Progress Tracker Banner */}
        {uploadProgress && (
          <div className="bg-gradient-to-r from-blue-700 via-indigo-600 to-blue-600 text-white px-5 py-3 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 animate-fadeIn">
            <div className="flex items-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin shrink-0 text-white" />
              <div>
                <div className="font-bold text-xs sm:text-sm flex items-center gap-2">
                  <span>{uploadProgress.title}</span>
                  <span className="bg-white/20 px-2 py-0.5 rounded-full text-[11px] font-mono font-bold tracking-wider">
                    {uploadProgress.percent}%
                  </span>
                </div>
                <p className="text-[11px] text-blue-100 mt-0.5">{uploadProgress.status}</p>
              </div>
            </div>
            <div className="w-full sm:w-64 bg-white/25 rounded-full h-2.5 overflow-hidden shrink-0 border border-white/20">
              <div 
                className="bg-white h-2.5 rounded-full transition-all duration-200 ease-out shadow-xs"
                style={{ width: `${uploadProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Success / Error notification */}
        {actionSuccess && (
          <div className="bg-emerald-600 text-white px-5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 shrink-0 shadow-xs animate-fadeIn">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
              <span>{actionSuccess}</span>
            </div>
            <button 
              type="button" 
              onClick={() => setActionSuccess(null)}
              className="text-white/80 hover:text-white text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        {error && (
          <div className="bg-[#DC2C2B] text-white px-5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 shrink-0 shadow-xs animate-fadeIn">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-white shrink-0" />
              <span>{error}</span>
            </div>
            <button 
              type="button" 
              onClick={() => setError(null)}
              className="text-white/80 hover:text-white text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Modal Main Body */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          
          {/* Left Sidebar: Stoves List */}
          <div className="w-full md:w-80 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col bg-slate-100/60 shrink-0">
            {/* Search */}
            <div className="p-2.5 border-b border-slate-200/80 bg-white">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search stove by name or model..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-rose-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Category Filter Pills (Easy Tab Separation) */}
            <div className="px-2.5 py-2 border-b border-slate-200/80 bg-white flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedCategoryTab('all')}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                  selectedCategoryTab === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({stoves.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategoryTab('stoves')}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  selectedCategoryTab === 'stoves'
                    ? 'bg-[#DC2C2B] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>🔥 Stoves</span>
                <span className="text-[9px] opacity-80">({stoveCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategoryTab('dosa')}
                className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  selectedCategoryTab === 'dosa'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>🍳 Dosa Tawa</span>
                <span className="text-[9px] opacity-80">({dosaCount})</span>
              </button>
            </div>

            {/* List with Clear Visual Separation and Distinct Cards */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
              {loading ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#DC2C2B]" />
                  Loading stoves...
                </div>
              ) : filteredStoves.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs bg-white rounded-xl border border-slate-200">
                  No stove found.
                </div>
              ) : (
                <>
                  {/* Category 1: Rocket Stoves */}
                  {(selectedCategoryTab === 'all' || selectedCategoryTab === 'stoves') && (() => {
                    const group = filteredStoves.filter(s => s.modelCode?.startsWith('M') || (s.category || '').toLowerCase().includes('stove'));
                    if (group.length === 0) return null;
                    return (
                      <div className="space-y-2.5">
                        {selectedCategoryTab === 'all' && (
                          <div className="flex items-center justify-between px-1.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-700">
                            <span className="flex items-center gap-1 text-slate-800">
                              <Flame className="w-3.5 h-3.5 text-[#DC2C2B]" />
                              <span>Rocket Stoves</span>
                            </span>
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-slate-200 font-bold text-slate-700">
                              {group.length} models
                            </span>
                          </div>
                        )}
                        {group.map((s) => {
                          const isSelected = selectedStove?._id === s._id && activeTab !== 'catalogue';
                          const photoCount = s.images?.length || 0;
                          const videoCount = s.videos?.length || 0;
                          const lowerName = (s.name || '').toLowerCase();
                          const isTurbo = lowerName.includes('turbo') || (lowerName.includes('with fan') && !lowerName.includes('without fan'));
                          const isEco = lowerName.includes('eco') || lowerName.includes('without fan');

                          return (
                            <button
                              key={s._id}
                              type="button"
                              onClick={() => {
                                setSelectedStove(s);
                                if (activeTab === 'catalogue') setActiveTab('images');
                              }}
                              className={`w-full text-left p-3 rounded-2xl border transition-colors duration-150 cursor-pointer block relative group ${
                                isSelected
                                  ? 'bg-white border-2 border-[#DC2C2B] shadow-sm ring-2 ring-[#DC2C2B]/15'
                                  : 'bg-white border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/40 hover:shadow-xs'
                              }`}
                            >
                              {/* Left active red indicator */}
                              {isSelected && (
                                <div className="absolute left-0 top-3 bottom-3 w-1.5 bg-[#DC2C2B] rounded-r-full" />
                              )}

                              {/* Row 1: Model Code Badge + Feature Tag + Formatted Price */}
                              <div className="flex items-center justify-between gap-1.5 mb-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span className={`px-2 py-0.5 rounded-lg font-mono text-[10px] font-black shrink-0 tracking-wide shadow-2xs ${
                                    isSelected
                                      ? 'bg-[#DC2C2B] text-white'
                                      : 'bg-slate-900 text-white'
                                  }`}>
                                    {s.modelCode || 'Model'}
                                  </span>
                                  {isTurbo && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200/80">
                                      ⚡ Turbo
                                    </span>
                                  )}
                                  {isEco && !isTurbo && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                      🌱 Eco
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-xs font-black text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded-md border border-emerald-200/60 shadow-2xs shrink-0">
                                  {s.formattedPrice}
                                </span>
                              </div>

                              {/* Row 2: Full Product Title */}
                              <h4 className="text-xs font-bold text-slate-900 leading-snug my-1 line-clamp-2" title={s.name}>
                                {s.shortName || s.name}
                              </h4>

                              {/* Row 3: Media Badges + Selection indicator / Chevron */}
                              <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100/90">
                                <div className="flex items-center gap-1.5">
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] ${
                                    photoCount > 0 
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold shadow-2xs' 
                                      : 'bg-slate-100 text-slate-400 font-medium'
                                  }`}>
                                    <ImageIcon className="w-2.5 h-2.5" />
                                    <span>{photoCount} photo{photoCount === 1 ? '' : 's'}</span>
                                  </span>
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] ${
                                    videoCount > 0 
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200/80 font-bold shadow-2xs' 
                                      : 'bg-slate-100 text-slate-400 font-medium'
                                  }`}>
                                    <VideoIcon className="w-2.5 h-2.5" />
                                    <span>{videoCount} video{videoCount === 1 ? '' : 's'}</span>
                                  </span>
                                </div>

                                {/* Right Action Hint */}
                                <div className="shrink-0">
                                  {isSelected ? (
                                    <span className="text-[10px] font-bold text-[#DC2C2B] flex items-center gap-0.5">
                                      <span>Active</span>
                                      <ChevronRight className="w-3 h-3 stroke-[2.5]" />
                                    </span>
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 transition-colors" />
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Category 2: Commercial Dosa Tawas */}
                  {(selectedCategoryTab === 'all' || selectedCategoryTab === 'dosa') && (() => {
                    const group = filteredStoves.filter(s => !(s.modelCode?.startsWith('M') || (s.category || '').toLowerCase().includes('stove')));
                    if (group.length === 0) return null;
                    return (
                      <div className="space-y-2.5 pt-1.5">
                        {selectedCategoryTab === 'all' && (
                          <div className="flex items-center justify-between px-1.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-900">
                            <span className="flex items-center gap-1">
                              <Layers className="w-3.5 h-3.5 text-amber-600" />
                              <span>Commercial Dosa Tawas</span>
                            </span>
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-100 font-bold text-amber-800">
                              {group.length} models
                            </span>
                          </div>
                        )}
                        {group.map((s) => {
                          const isSelected = selectedStove?._id === s._id && activeTab !== 'catalogue';
                          const photoCount = s.images?.length || 0;
                          const videoCount = s.videos?.length || 0;

                          return (
                            <button
                              key={s._id}
                              type="button"
                              onClick={() => {
                                setSelectedStove(s);
                                if (activeTab === 'catalogue') setActiveTab('images');
                              }}
                              className={`w-full text-left p-3 rounded-2xl border transition-colors duration-150 cursor-pointer block relative group ${
                                isSelected
                                  ? 'bg-white border-2 border-[#DC2C2B] shadow-sm ring-2 ring-[#DC2C2B]/15'
                                  : 'bg-white border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/40 hover:shadow-xs'
                              }`}
                            >
                              {/* Left active red indicator */}
                              {isSelected && (
                                <div className="absolute left-0 top-3 bottom-3 w-1.5 bg-[#DC2C2B] rounded-r-full" />
                              )}

                              {/* Row 1: Model Code Badge + Feature Tag + Formatted Price */}
                              <div className="flex items-center justify-between gap-1.5 mb-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span className={`px-2 py-0.5 rounded-lg font-mono text-[10px] font-black shrink-0 tracking-wide shadow-2xs ${
                                    isSelected
                                      ? 'bg-[#DC2C2B] text-white'
                                      : 'bg-amber-800 text-white'
                                  }`}>
                                    {s.modelCode || 'Model'}
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-orange-50 text-orange-700 border border-orange-200/80">
                                    🍳 Commercial
                                  </span>
                                </div>
                                <span className="font-mono text-xs font-black text-emerald-700 bg-emerald-50/80 px-2 py-0.5 rounded-md border border-emerald-200/60 shadow-2xs shrink-0">
                                  {s.formattedPrice}
                                </span>
                              </div>

                              {/* Row 2: Full Product Title */}
                              <h4 className="text-xs font-bold text-slate-900 leading-snug my-1 line-clamp-2" title={s.name}>
                                {s.shortName || s.name}
                              </h4>

                              {/* Row 3: Media Badges + Selection indicator / Chevron */}
                              <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-100/90">
                                <div className="flex items-center gap-1.5">
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] ${
                                    photoCount > 0 
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold shadow-2xs' 
                                      : 'bg-slate-100 text-slate-400 font-medium'
                                  }`}>
                                    <ImageIcon className="w-2.5 h-2.5" />
                                    <span>{photoCount} photo{photoCount === 1 ? '' : 's'}</span>
                                  </span>
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] ${
                                    videoCount > 0 
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200/80 font-bold shadow-2xs' 
                                      : 'bg-slate-100 text-slate-400 font-medium'
                                  }`}>
                                    <VideoIcon className="w-2.5 h-2.5" />
                                    <span>{videoCount} video{videoCount === 1 ? '' : 's'}</span>
                                  </span>
                                </div>

                                {/* Right Action Hint */}
                                <div className="shrink-0">
                                  {isSelected ? (
                                    <span className="text-[10px] font-bold text-[#DC2C2B] flex items-center gap-0.5">
                                      <span>Active</span>
                                      <ChevronRight className="w-3 h-3 stroke-[2.5]" />
                                    </span>
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-600 transition-colors" />
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>

          {/* Right Workspace */}
          <div className="flex-1 flex flex-col bg-white overflow-hidden">
            {selectedStove ? (
              <div className="flex-1 flex flex-col overflow-hidden">
                {/* Stove Model Header Card */}
                <div className="p-4 sm:p-5 border-b border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white shrink-0">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-md bg-rose-50 text-[#DC2C2B] font-mono font-bold text-xs border border-rose-200">
                        Model: {selectedStove.modelCode}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-mono font-bold text-xs border border-emerald-200">
                        {selectedStove.formattedPrice}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold text-[11px]">
                        {selectedStove.category}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      {selectedStove.name}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                      {selectedStove.description || 'Sturdy domestic/commercial rocket stove.'}
                    </p>
                  </div>

                  {/* Upload Trigger Buttons */}
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={imageInputRef}
                      type="file"
                      multiple
                      accept="image/*,.webp,.png,.jpg,.jpeg,.jfif"
                      className="hidden"
                      onChange={(e) => processImageFiles(e.target.files)}
                    />
                    <input
                      ref={videoInputRef}
                      type="file"
                      multiple
                      accept="video/*,.mp4,.webm,.mov,.mkv"
                      className="hidden"
                      onChange={(e) => processVideoFiles(e.target.files)}
                    />
                    <input
                      ref={catalogueInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => processCatalogueFile(e.target.files?.[0])}
                    />

                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={uploadingImages}
                      className="px-3 py-1.5 bg-[#DC2C2B] hover:bg-[#b82322] text-white text-xs font-bold rounded-xl transition-colors shadow-2xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {uploadingImages ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UploadCloud className="w-3.5 h-3.5" />
                      )}
                      <span>Upload Photos</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      disabled={uploadingVideos}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors shadow-2xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {uploadingVideos ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Film className="w-3.5 h-3.5" />
                      )}
                      <span>Upload Videos</span>
                    </button>
                  </div>
                </div>

                {/* Media Tabs: Photos vs Videos vs Master Catalogue */}
                <div className="flex border-b border-slate-200 px-5 pt-3 shrink-0 bg-white">
                  <button
                    type="button"
                    onClick={() => setActiveTab('images')}
                    className={`pb-3 px-3 text-xs font-bold transition-colors flex items-center gap-2 border-b-2 cursor-pointer ${
                      activeTab === 'images'
                        ? 'border-[#DC2C2B] text-[#DC2C2B]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Stove Photos ({selectedStove.images?.length || 0})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('videos')}
                    className={`pb-3 px-3 text-xs font-bold transition-colors flex items-center gap-2 border-b-2 cursor-pointer ${
                      activeTab === 'videos'
                        ? 'border-[#DC2C2B] text-[#DC2C2B]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <VideoIcon className="w-4 h-4" />
                    <span>Demo Videos ({selectedStove.videos?.length || 0})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('catalogue')}
                    className={`pb-3 px-3 text-xs font-bold transition-colors flex items-center gap-2 border-b-2 cursor-pointer ${
                      activeTab === 'catalogue'
                        ? 'border-[#DC2C2B] text-[#DC2C2B]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>Complete Catalogue (Master PDF)</span>
                    {catalogue && (
                      <span className="w-2 h-2 rounded-full bg-emerald-500" title="PDF Uploaded"></span>
                    )}
                  </button>
                </div>

                {/* Workspace Content Area */}
                <div 
                  className="flex-1 overflow-y-auto p-5 relative"
                  onDragEnter={handleDragEnter}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  {/* Full Dropzone Overlay while Dragging */}
                  {isDragging && (
                    <div className="absolute inset-0 bg-[#DC2C2B]/10 border-2 border-dashed border-[#DC2C2B] rounded-xl z-30 flex flex-col items-center justify-center pointer-events-none backdrop-blur-2xs animate-fade-in">
                      <div className="w-14 h-14 rounded-full bg-white shadow-lg flex items-center justify-center text-[#DC2C2B] mb-2 animate-bounce">
                        <UploadCloud className="w-7 h-7" />
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {activeTab === 'catalogue' ? 'Drop Master Catalogue PDF here' : `Drop files here to upload`}
                      </p>
                    </div>
                  )}

                  {/* MASTER CATALOGUE TAB */}
                  {activeTab === 'catalogue' ? (
                    <div className="w-full h-full flex flex-col gap-1.5">
                      {uploadProgress && uploadProgress.type === 'catalogue' ? (
                        <div className="bg-blue-50 border-2 border-blue-400 rounded-xl p-4 text-center animate-pulse">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto mb-1.5 animate-spin">
                            <Loader2 className="w-4 h-4" />
                          </div>
                          <h4 className="text-xs font-bold text-blue-950 mb-0.5">
                            {uploadProgress.title}
                          </h4>
                          <p className="text-[11px] text-blue-700 mb-2 font-medium">
                            {uploadProgress.status}
                          </p>
                          <div className="w-full max-w-sm mx-auto bg-blue-200 rounded-full h-2 overflow-hidden border border-blue-300">
                            <div 
                              className="bg-blue-600 h-2 rounded-full transition-all duration-200 ease-out"
                              style={{ width: `${uploadProgress.percent}%` }}
                            />
                          </div>
                        </div>
                      ) : catalogue ? (
                        <div className="flex-1 flex flex-col gap-1.5 min-h-0">
                          {/* Ultra-Slim Header Bar */}
                          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-3.5 h-3.5 text-[#DC2C2B] shrink-0" />
                              <span className="text-xs font-bold text-slate-900 truncate max-w-[220px] sm:max-w-md" title={catalogue.originalName}>
                                {catalogue.originalName || 'Complete_Product_Catalogue_2026.pdf'}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono hidden sm:inline shrink-0">
                                ({catalogue.formattedSize || 'PDF'})
                              </span>
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100/80 text-emerald-800 shrink-0">
                                Active
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0 ml-auto">
                              <button
                                type="button"
                                onClick={() => triggerMediaDownload('/stoves/catalogue/download', catalogue.originalName || 'Catalogue.pdf')}
                                className="px-2 py-0.5 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold rounded flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                                title="Download PDF"
                              >
                                <Download className="w-3 h-3" />
                                <span className="hidden sm:inline">Download</span>
                              </button>
                              <a
                                href={getStoveAssetUrl('/stoves/catalogue/file')}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold rounded border border-slate-200 flex items-center gap-1 cursor-pointer transition-colors"
                                title="Open PDF in new tab"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span className="hidden sm:inline">Full Window</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => catalogueInputRef.current?.click()}
                                className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-[#DC2C2B] text-[10px] font-bold rounded border border-rose-200 flex items-center gap-1 cursor-pointer transition-colors"
                                title="Replace with new PDF"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Replace</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleDeleteCatalogue}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                title="Delete Master Catalogue"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Full Screen Area for Live PDF Reader */}
                          <div className="w-full flex-1 min-h-[660px] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 shadow-inner relative">
                            <object
                              data={`${getStoveAssetUrl('/stoves/catalogue/file')}#toolbar=1&navpanes=0`}
                              type="application/pdf"
                              className="w-full h-full min-h-[660px]"
                            >
                              <iframe
                                src={`${getStoveAssetUrl('/stoves/catalogue/file')}#toolbar=1&navpanes=0`}
                                title="Complete 2026 Product Catalogue Live Preview"
                                className="w-full h-full min-h-[660px] border-0"
                              >
                                <div className="p-6 text-center text-xs text-slate-500">
                                  <p className="font-semibold text-slate-700 mb-2">Embedded PDF reader preview unavailable on this device</p>
                                  <a
                                    href={getStoveAssetUrl('/stoves/catalogue/file')}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold text-xs"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>Click to Open PDF Document</span>
                                  </a>
                                </div>
                              </iframe>
                            </object>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center max-w-xl mx-auto">
                          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#DC2C2B] flex items-center justify-center mx-auto mb-2.5">
                            <FileText className="w-6 h-6" />
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 mb-0.5">
                            Upload Complete 2026 Product Catalogue (PDF)
                          </h3>
                          <p className="text-xs text-slate-500 mb-4">
                            Master PDF containing technical specs, live photos, and pricing for all 15 models.
                          </p>

                          <div 
                            onClick={() => catalogueInputRef.current?.click()}
                            className="border-2 border-dashed border-slate-300 hover:border-[#DC2C2B] rounded-2xl p-6 text-center cursor-pointer transition-colors bg-white group"
                          >
                            <UploadCloud className="w-8 h-8 text-slate-400 group-hover:text-[#DC2C2B] mx-auto mb-2 transition-colors" />
                            <h4 className="text-xs font-bold text-slate-800 mb-0.5">
                              Drop Master Catalogue PDF here, or <span className="text-[#DC2C2B] underline">click to browse</span>
                            </h4>
                            <p className="text-[11px] text-slate-400">
                              Supports PDF documents up to 100MB
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Compact Drag & Drop Trigger Bar or Active Progress Indicator */}
                      {uploadProgress && (uploadProgress.type === activeTab || (activeTab === 'images' && uploadProgress.type === 'images') || (activeTab === 'videos' && uploadProgress.type === 'videos')) ? (
                        <div className="mb-5 border-2 border-blue-400 bg-blue-50/90 rounded-2xl p-5 text-center transition-all animate-pulse shadow-xs">
                          <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 mx-auto mb-2 animate-spin">
                            <Loader2 className="w-5 h-5" />
                          </div>
                          <h4 className="text-xs sm:text-sm font-bold text-blue-950 mb-0.5">
                            {uploadProgress.title}
                          </h4>
                          <p className="text-xs text-blue-700 mb-3 font-medium">
                            {uploadProgress.status}
                          </p>
                          <div className="w-full max-w-md mx-auto bg-blue-200 rounded-full h-2.5 overflow-hidden border border-blue-300">
                            <div 
                              className="bg-blue-600 h-2.5 rounded-full transition-all duration-200 ease-out"
                              style={{ width: `${uploadProgress.percent}%` }}
                            />
                          </div>
                          <div className="text-xs font-mono font-bold text-blue-900 mt-1.5">
                            {uploadProgress.percent}% Completed
                          </div>
                        </div>
                      ) : (
                        <div 
                          onClick={() => activeTab === 'images' ? imageInputRef.current?.click() : videoInputRef.current?.click()}
                          className="mb-5 border-2 border-dashed border-slate-200 hover:border-[#DC2C2B] rounded-2xl p-4 sm:p-5 text-center cursor-pointer transition-colors bg-slate-50/50 hover:bg-rose-50/30 group"
                        >
                          <div className="w-8 h-8 rounded-full bg-white shadow-2xs border border-slate-200 group-hover:border-rose-200 flex items-center justify-center text-slate-400 group-hover:text-[#DC2C2B] mx-auto mb-1.5 transition-colors">
                            <UploadCloud className="w-4 h-4" />
                          </div>
                          <h4 className="text-xs font-bold text-slate-800">
                            Drag & drop {activeTab === 'images' ? 'photos' : 'videos'} here, or <span className="text-[#DC2C2B] underline">click to browse</span>
                          </h4>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {activeTab === 'images' 
                              ? 'Supports JPG, PNG, WebP • Auto-optimized to fast WebP on server disk' 
                              : 'Supports MP4, WebM, MOV • High-speed video streaming from server disk'}
                          </p>
                        </div>
                      )}

                      {/* IMAGES TAB */}
                      {activeTab === 'images' ? (
                        <div>
                          {selectedStove.images?.length === 0 ? (
                            <div className="border border-slate-200 rounded-2xl p-8 text-center flex flex-col items-center justify-center bg-slate-50/40">
                              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                                <ImageIcon className="w-5 h-5" />
                              </div>
                              <h4 className="text-xs font-bold text-slate-700 mb-0.5">No Photos Uploaded Yet</h4>
                              <p className="text-[11px] text-slate-400 max-w-sm">
                                Use the dropzone above or click to upload photos for {selectedStove.shortName || selectedStove.name}.
                              </p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                              {selectedStove.images.map((img, index) => {
                                const fullUrl = getStoveAssetUrl(img.url);
                                const thumbUrl = getStoveAssetUrl(img.thumbnailUrl || img.url);

                                return (
                                  <div 
                                    key={img._id || img.filename} 
                                    onClick={() => openImageViewer(index)}
                                    className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50/90 aspect-square p-2.5 shadow-2xs hover:shadow-md transition-all flex items-center justify-center select-none cursor-pointer"
                                  >
                                    <img
                                      src={thumbUrl}
                                      alt={img.originalName || 'Stove image'}
                                      loading="lazy"
                                      className="max-h-full max-w-full object-contain filter drop-shadow-2xs select-none group-hover:scale-105 transition-transform duration-200"
                                      onError={(e) => {
                                        if (e.target.src !== fullUrl) e.target.src = fullUrl;
                                      }}
                                    />

                                    {/* Multiple Images Counter Badge */}
                                    {selectedStove.images.length > 1 && (
                                      <div className="absolute top-2 right-2 bg-slate-900/75 text-white text-[10px] font-bold px-2 py-0.5 rounded-full backdrop-blur-xs z-10">
                                        {index + 1} / {selectedStove.images.length}
                                      </div>
                                    )}

                                    {/* Hover actions */}
                                    <div className="absolute inset-0 bg-slate-900/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2 z-20">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openImageViewer(index);
                                        }}
                                        className="px-3 py-1.5 bg-white text-slate-900 rounded-lg shadow-sm font-bold text-xs flex items-center gap-1.5 transition-all hover:scale-105 cursor-pointer"
                                        title="View full size image"
                                      >
                                        <Eye className="w-3.5 h-3.5 text-[#DC2C2B]" />
                                        <span>View Image</span>
                                      </button>

                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            triggerMediaDownload(img.url, `${selectedStove.modelCode || 'stove'}-photo-${index + 1}.webp`);
                                          }}
                                          className="p-1.5 bg-white/90 hover:bg-white text-slate-800 rounded-lg shadow-sm transition-colors cursor-pointer"
                                          title="Download photo"
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </button>

                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteImage(img._id);
                                          }}
                                          className="p-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-sm transition-colors cursor-pointer"
                                          title="Delete from server"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    {/* WebP badge */}
                                    <div className="absolute bottom-1.5 left-1.5 bg-slate-900/70 text-white text-[9px] font-mono px-1.5 py-0.5 rounded backdrop-blur-xs pointer-events-none z-10">
                                      WEBP • {(img.size / 1024).toFixed(0)}KB
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ) : (
                        /* VIDEOS TAB */
                        <div>
                          {selectedStove.videos?.length === 0 ? (
                            <div className="border border-slate-200 rounded-2xl p-8 text-center flex flex-col items-center justify-center bg-slate-50/40">
                              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                                <Film className="w-5 h-5" />
                              </div>
                              <h4 className="text-xs font-bold text-slate-700 mb-0.5">No Videos Uploaded Yet</h4>
                              <p className="text-[11px] text-slate-400 max-w-sm">
                                Use the dropzone above or click to upload demo videos for {selectedStove.shortName || selectedStove.name}.
                              </p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                              {selectedStove.videos.map((vid) => {
                                const vidUrl = getStoveAssetUrl(vid.url);
                                return (
                                  <div
                                    key={vid._id || vid.filename}
                                    className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs hover:shadow-md transition-all flex flex-col"
                                  >
                                    <div className="relative aspect-video bg-black flex items-center justify-center group">
                                      <video
                                        src={vidUrl}
                                        preload="metadata"
                                        className="w-full h-full object-cover"
                                      />
                                      <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center transition-opacity">
                                        <button
                                          type="button"
                                          onClick={() => setPreviewMedia({ type: 'video', url: vidUrl, title: vid.title || selectedStove.name })}
                                          className="w-12 h-12 rounded-full bg-white/90 hover:bg-white text-[#DC2C2B] flex items-center justify-center shadow-lg transition-transform group-hover:scale-110 cursor-pointer"
                                        >
                                          <Play className="w-5 h-5 ml-0.5 fill-current" />
                                        </button>
                                      </div>
                                    </div>
                                    <div className="p-3 flex items-center justify-between gap-2 border-t border-slate-100">
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-800 truncate" title={vid.title || vid.originalName}>
                                          {vid.title || vid.originalName || 'Stove Demo Video'}
                                        </p>
                                        <p className="text-[10px] text-slate-400">
                                          {(vid.size / (1024 * 1024)).toFixed(1)} MB • Server Stream
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => triggerMediaDownload(vid.url, `${selectedStove.modelCode || 'stove'}-demo.mp4`)}
                                          className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                          title="Download video"
                                        >
                                          <Download className="w-4 h-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteVideo(vid._id)}
                                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                          title="Delete video from server"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 text-xs">
                <Flame className="w-10 h-10 text-slate-200 mb-2" />
                Select a stove model from the left sidebar to manage photos and demo videos.
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500">
            All media files are stored on server disk (`uploads/stoves/`) with zero database bloat.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Full Media Lightbox with Next / Previous Arrow Navigation */}
        {previewMedia && (
          <div 
            className="fixed inset-0 z-[120] bg-black/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in select-none"
            onClick={() => setPreviewMedia(null)}
          >
            {/* Top Toolbar */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-50">
              <div className="flex items-center gap-2">
                <span className="bg-white/20 text-white text-xs font-bold px-3 py-1 rounded-full backdrop-blur-md border border-white/20">
                  {previewMedia.type === 'image' && selectedStove?.images?.length > 1
                    ? `Photo ${previewMedia.index + 1} of ${selectedStove.images.length}`
                    : previewMedia.type === 'video' ? 'Demo Video' : 'Photo Preview'}
                </span>
                <span className="text-white/80 text-xs font-semibold truncate max-w-xs sm:max-w-md hidden sm:inline">
                  {selectedStove?.name}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerMediaDownload(previewMedia.url, `${selectedStove?.modelCode || 'stove'}-photo.webp`);
                  }}
                  className="px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold rounded-xl backdrop-blur-md flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Download photo"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMedia(null)}
                  className="p-1.5 text-white/80 hover:text-white rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md transition-colors cursor-pointer"
                  title="Close viewer (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Left Previous Arrow */}
            {previewMedia.type === 'image' && selectedStove?.images?.length > 1 && (
              <button
                type="button"
                onClick={handlePrevImage}
                className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 z-50 w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/25 flex items-center justify-center transition-all shadow-2xl hover:scale-105 cursor-pointer"
                title="Previous photo (Left Arrow)"
              >
                <ChevronLeft className="w-6 h-6 sm:w-8 sm:h-8" />
              </button>
            )}

            {/* Right Next Arrow */}
            {previewMedia.type === 'image' && selectedStove?.images?.length > 1 && (
              <button
                type="button"
                onClick={handleNextImage}
                className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 z-50 w-11 h-11 sm:w-14 sm:h-14 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/25 flex items-center justify-center transition-all shadow-2xl hover:scale-105 cursor-pointer"
                title="Next photo (Right Arrow)"
              >
                <ChevronRight className="w-6 h-6 sm:w-8 sm:h-8" />
              </button>
            )}

            {/* Main Center Image / Video Display */}
            <div 
              className="relative max-w-4xl max-h-[82vh] w-full flex flex-col items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              {previewMedia.type === 'image' ? (
                <img
                  key={previewMedia.url}
                  src={previewMedia.url}
                  alt={previewMedia.title}
                  className="max-h-[72vh] max-w-full rounded-2xl shadow-2xl object-contain border border-white/10 filter drop-shadow-2xl transition-all duration-200"
                />
              ) : (
                <video
                  src={previewMedia.url}
                  controls
                  autoPlay
                  className="max-h-[72vh] max-w-full rounded-2xl shadow-2xl border border-white/10 bg-black"
                />
              )}

              <p className="text-white/80 text-xs mt-2 font-semibold text-center truncate max-w-lg">
                {previewMedia.title}
              </p>

              {/* Bottom Thumbnail Navigation Strip for Multiple Images */}
              {previewMedia.type === 'image' && selectedStove?.images?.length > 1 && (
                <div className="flex items-center gap-2 mt-3 p-1.5 bg-black/60 backdrop-blur-md rounded-xl border border-white/15 overflow-x-auto max-w-full">
                  {selectedStove.images.map((img, idx) => {
                    const isSelected = previewMedia.index === idx;
                    const thumbUrl = getStoveAssetUrl(img.thumbnailUrl || img.url);
                    return (
                      <button
                        key={img._id || idx}
                        type="button"
                        onClick={() => openImageViewer(idx)}
                        className={`w-11 h-11 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                          isSelected ? 'border-[#DC2C2B] scale-105' : 'border-transparent opacity-60 hover:opacity-100'
                        }`}
                        title={`Jump to photo ${idx + 1}`}
                      >
                        <img src={thumbUrl} alt="" className="w-full h-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>,
    document.body
  );
};

export default StoveMediaManagerModal;
