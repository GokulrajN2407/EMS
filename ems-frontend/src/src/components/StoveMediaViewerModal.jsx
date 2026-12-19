import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import { 
  X, 
  Flame, 
  Image as ImageIcon, 
  Video as VideoIcon, 
  Play, 
  Loader2, 
  Maximize2,
  Copy,
  Check,
  Download,
  Send,
  FileText,
  Phone,
  User,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye
} from 'lucide-react';
import { 
  getStoveAssetUrl, 
  triggerMediaDownload, 
  generateStoveWhatsAppUrl, 
  generateSingleMediaWhatsAppUrl,
  copyImageToClipboard,
  shareStoveToWhatsApp,
  shareSingleMediaToWhatsApp
} from '../utils/stoveMediaUtils';

const StoveMediaViewerModal = ({ 
  isOpen, 
  onClose, 
  stoveNameOrId,
  customerPhone = '',
  customerName = '' 
}) => {
  const [stove, setStove] = useState(null);
  const [allStoves, setAllStoves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('images'); // 'images' | 'videos'
  const [previewMedia, setPreviewMedia] = useState(null);
  const [copiedUrl, setCopiedUrl] = useState(null);
  const [shareToast, setShareToast] = useState(null);

  // WhatsApp Customer Target State
  const [targetPhone, setTargetPhone] = useState(customerPhone || '');
  const [targetName, setTargetName] = useState(customerName || '');
  const [showPhoneEditor, setShowPhoneEditor] = useState(false);

  // Master Catalogue metadata
  const [catalogue, setCatalogue] = useState(null);

  // Sync props when opening
  useEffect(() => {
    if (customerPhone) setTargetPhone(customerPhone);
    if (customerName) setTargetName(customerName);
  }, [customerPhone, customerName]);

  useEffect(() => {
    if (!isOpen) return;

    const fetchStoveData = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Fetch stoves and catalogue concurrently
        const [stovesRes, catRes] = await Promise.all([
          API.get('/stoves'),
          API.get('/stoves/catalogue').catch(() => ({ data: { exists: false } }))
        ]);

        const list = stovesRes.data?.stoves || [];
        setAllStoves(list);

        if (catRes.data?.exists) {
          setCatalogue(catRes.data.catalogue);
        }

        const q = String(stoveNameOrId || '').toLowerCase().trim();
        let matched = null;
        if (q) {
          matched = list.find(s => 
            s._id === stoveNameOrId ||
            s.productId === stoveNameOrId ||
            s.name?.toLowerCase() === q ||
            (s.modelCode && s.modelCode.toLowerCase() === q) ||
            (s.shortName && s.shortName.toLowerCase().includes(q)) ||
            (s.name && q.includes(s.name.toLowerCase())) ||
            (s.shortName && q.includes(s.shortName.toLowerCase()))
          );
        }

        // Graceful fallback to first stove in list
        if (!matched && list.length > 0) {
          matched = list[0];
        }

        if (matched) {
          setStove(matched);
        } else {
          setError(`No catalogue media found.`);
        }
      } catch (err) {
        console.error('Fetch Stove Media Error:', err);
        setError('Failed to load stove media.');
      } finally {
        setLoading(false);
      }
    };

    fetchStoveData();
  }, [isOpen, stoveNameOrId]);

  const handleCopyLink = (url) => {
    const full = getStoveAssetUrl(url);
    navigator.clipboard.writeText(full);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const handleSendEntireStoveWhatsApp = async () => {
    if (!stove) return;
    let phone = targetPhone;
    if (!phone) {
      phone = window.prompt("Enter customer WhatsApp mobile number (e.g. 9487627000):", "");
      if (!phone) return;
      setTargetPhone(phone);
    }
    await shareStoveToWhatsApp({
      stove,
      customerPhone: phone,
      customerName: targetName,
      onStatus: (msg) => {
        setShareToast(msg);
        setTimeout(() => setShareToast(null), 4500);
      }
    });
  };

  const handleSendSingleMediaWhatsApp = async (mediaUrl, mediaType) => {
    let phone = targetPhone;
    if (!phone) {
      phone = window.prompt("Enter customer WhatsApp mobile number (e.g. 9487627000):", "");
      if (!phone) return;
      setTargetPhone(phone);
    }
    await shareSingleMediaToWhatsApp({
      mediaUrl,
      mediaType,
      stove,
      customerPhone: phone,
      customerName: targetName,
      onStatus: (msg) => {
        setShareToast(msg);
        setTimeout(() => setShareToast(null), 4500);
      }
    });
  };

  // Open image lightbox viewer at specific index
  const openImageViewer = (index) => {
    if (!stove?.images?.[index]) return;
    const img = stove.images[index];
    setPreviewMedia({
      type: 'image',
      index,
      url: getStoveAssetUrl(img.url),
      title: img.originalName || `${stove.name} - Photo ${index + 1}`
    });
  };

  const handlePrevImage = (e) => {
    if (e) e.stopPropagation();
    if (!stove?.images?.length || previewMedia?.type !== 'image') return;
    const total = stove.images.length;
    const prevIdx = (previewMedia.index - 1 + total) % total;
    const img = stove.images[prevIdx];
    setPreviewMedia({
      type: 'image',
      index: prevIdx,
      url: getStoveAssetUrl(img.url),
      title: img.originalName || `${stove.name} - Photo ${prevIdx + 1}`
    });
  };

  const handleNextImage = (e) => {
    if (e) e.stopPropagation();
    if (!stove?.images?.length || previewMedia?.type !== 'image') return;
    const total = stove.images.length;
    const nextIdx = (previewMedia.index + 1) % total;
    const img = stove.images[nextIdx];
    setPreviewMedia({
      type: 'image',
      index: nextIdx,
      url: getStoveAssetUrl(img.url),
      title: img.originalName || `${stove.name} - Photo ${nextIdx + 1}`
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
  }, [previewMedia, stove]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in">
      <div 
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-4xl my-auto overflow-hidden transition-all flex flex-col max-h-[88vh] text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#DC2C2B]/10 text-[#DC2C2B] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {stove ? (stove.shortName || stove.name) : 'Stove Photos & Videos'}
                </h3>
                {stove?.modelCode && (
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-[#DC2C2B] border border-rose-200 shrink-0">
                    {stove.modelCode}
                  </span>
                )}
              </div>
              {stove && (
                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 flex-wrap">
                  <span className="font-bold text-emerald-700">{stove.formattedPrice}</span>
                  <span>•</span>
                  <span>{stove.images?.length || 0} Photos</span>
                  <span>•</span>
                  <span>{stove.videos?.length || 0} Videos</span>
                  {stove.status && (
                    <>
                      <span>•</span>
                      <span className="text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200/60 text-[10px]">
                        {stove.status}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {stove && (
              <button
                type="button"
                onClick={handleSendEntireStoveWhatsApp}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                title="Send all photos, videos, pricing and specs directly to customer WhatsApp"
              >
                <Send className="w-3.5 h-3.5" />
                <span>WhatsApp to Customer</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* WhatsApp Share Status Banner */}
        {shareToast && (
          <div className="bg-emerald-600 text-white px-5 py-2.5 text-xs font-bold flex items-center justify-between gap-3 shrink-0 shadow-xs animate-fadeIn">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
              <span>{shareToast}</span>
            </div>
            <button 
              type="button" 
              onClick={() => setShareToast(null)}
              className="text-white/80 hover:text-white text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Customer Phone & Catalogue Banner Bar */}
        <div className="px-5 py-2.5 bg-slate-100/70 border-b border-slate-200 text-xs flex flex-wrap items-center justify-between gap-3">
          {/* Target Customer WhatsApp Indicator */}
          <div className="flex items-center gap-2 text-slate-600">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              Customer:
            </span>
            {showPhoneEditor ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Customer Phone (e.g. 9487627000)"
                  value={targetPhone}
                  onChange={(e) => setTargetPhone(e.target.value)}
                  className="px-2 py-0.5 text-xs bg-white border border-slate-300 rounded font-mono w-36"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPhoneEditor(false)}
                  className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 font-mono">
                <span className={targetPhone ? 'text-slate-900 font-bold' : 'text-slate-400 italic'}>
                  {targetPhone || 'No phone set (manual)'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPhoneEditor(true)}
                  className="text-[10px] text-slate-500 hover:text-slate-900 underline cursor-pointer"
                >
                  {targetPhone ? 'Edit' : 'Set Phone'}
                </button>
              </div>
            )}
          </div>

          {/* Master Catalogue Quick Download / Share */}
          {catalogue?.exists !== false && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triggerMediaDownload(catalogue?.downloadUrl || '/api/stoves/catalogue/download', 'The_SM_Groups_Catalogue.pdf')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs hover:bg-slate-50 transition-colors cursor-pointer"
                title="Download complete PDF product catalogue"
              >
                <FileText className="w-3.5 h-3.5 text-[#DC2C2B]" />
                <span>Download Master Catalogue (PDF)</span>
              </button>
            </div>
          )}
        </div>

        {/* Model Switcher Bar */}
        {allStoves.length > 1 && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center gap-1.5 overflow-x-auto text-xs shrink-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1">Switch Model:</span>
            {allStoves.map((s) => {
              const isCurrent = (stove?._id && s._id === stove._id) || (stove?.productId && s.productId === stove.productId);
              return (
                <button
                  key={s._id || s.productId}
                  type="button"
                  onClick={() => setStove(s)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all whitespace-nowrap cursor-pointer ${
                    isCurrent
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {s.modelCode || s.shortName || s.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="p-16 text-center text-slate-400 text-xs">
              <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-[#DC2C2B]" />
              Loading high-resolution stove media...
            </div>
          ) : error || !stove ? (
            <div className="p-12 text-center text-slate-500 text-xs">
              <Flame className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="font-semibold text-slate-700 mb-1">{error || 'Stove not found'}</p>
              <p className="text-slate-400">Please select an active model from the catalogue.</p>
            </div>
          ) : (
            <div>
              {/* Tabs */}
              <div className="flex items-center justify-between border-b border-slate-200 mb-5 pb-1">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab('images')}
                    className={`pb-2.5 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                      activeTab === 'images'
                        ? 'border-[#DC2C2B] text-[#DC2C2B]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>Photos ({stove.images?.length || 0})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('videos')}
                    className={`pb-2.5 text-xs sm:text-sm font-bold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                      activeTab === 'videos'
                        ? 'border-[#DC2C2B] text-[#DC2C2B]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <VideoIcon className="w-4 h-4" />
                    <span>Videos ({stove.videos?.length || 0})</span>
                  </button>
                </div>

                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Click <Download className="w-3 h-3 inline text-slate-600" /> to download or <Send className="w-3 h-3 inline text-emerald-600" /> to WhatsApp
                </span>
              </div>

              {/* IMAGES TAB */}
              {activeTab === 'images' ? (
                <div>
                  {stove.images?.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                      <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
                      No photos uploaded yet for this model.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                      {stove.images.map((img, index) => {
                        const fullUrl = getStoveAssetUrl(img.url);
                        const thumbUrl = getStoveAssetUrl(img.thumbnailUrl || img.url);

                        return (
                          <div 
                            key={img._id || img.filename}
                            className="group rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-2xs hover:shadow-md transition-all flex flex-col"
                          >
                            {/* Photo Thumbnail Container */}
                            <div 
                              className="relative aspect-square bg-slate-50/90 p-3 overflow-hidden cursor-pointer flex items-center justify-center border-b border-slate-100 group select-none"
                              onClick={() => openImageViewer(index)}
                              title="Click to view full photo"
                            >
                              <img
                                src={thumbUrl}
                                alt={stove.name}
                                loading="lazy"
                                className="max-h-full max-w-full object-contain filter drop-shadow-sm select-none transition-transform duration-200 group-hover:scale-105"
                                onError={(e) => {
                                  if (e.target.src !== fullUrl) e.target.src = fullUrl;
                                }}
                              />

                              {/* Multiple Images Counter Badge */}
                              {stove.images.length > 1 && (
                                <div className="absolute top-2 right-2 bg-slate-900/75 text-white text-[10px] font-bold px-2 py-0.5 rounded-full backdrop-blur-xs z-10">
                                  {index + 1} / {stove.images.length}
                                </div>
                              )}

                              <div className="absolute inset-0 bg-slate-900/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none z-20">
                                <span className="px-3 py-1.5 bg-white/95 rounded-xl text-slate-900 shadow-md font-bold text-xs flex items-center gap-1.5">
                                  <Eye className="w-3.5 h-3.5 text-[#DC2C2B]" />
                                  <span>View Photo</span>
                                </span>
                              </div>
                              <div className="absolute bottom-2 left-2 bg-slate-900/75 text-white text-[9px] font-mono px-1.5 py-0.5 rounded backdrop-blur-xs z-10">
                                WEBP • {(img.size / 1024).toFixed(0)}KB
                              </div>
                            </div>

                            {/* Card Actions Strip */}
                            <div className="p-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-1">
                              {/* Direct Download Button */}
                              <button
                                type="button"
                                onClick={() => triggerMediaDownload(img.url, `${stove.modelCode || 'stove'}-photo.webp`)}
                                className="flex-1 py-1 px-2 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                                title="Download image directly to your computer or phone"
                              >
                                <Download className="w-3.5 h-3.5 text-slate-600" />
                                <span>Download</span>
                              </button>

                              {/* WhatsApp Share Button */}
                              <button
                                type="button"
                                onClick={() => handleSendSingleMediaWhatsApp(img.url, 'image')}
                                className="flex-1 py-1 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-lg border border-emerald-200 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                                title="Send this photo directly to customer's WhatsApp"
                              >
                                <Send className="w-3.5 h-3.5 text-emerald-600" />
                                <span>WhatsApp</span>
                              </button>

                              {/* Copy Link Button */}
                              <button
                                type="button"
                                onClick={() => handleCopyLink(img.url)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                                title="Copy direct image link"
                              >
                                {copiedUrl === img.url ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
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
                  {stove.videos?.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 text-xs border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                      <VideoIcon className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
                      No demo videos uploaded yet for this model.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {stove.videos.map((vid) => {
                        const vidUrl = getStoveAssetUrl(vid.url);
                        return (
                          <div 
                            key={vid._id || vid.filename}
                            className="rounded-2xl border border-slate-200 overflow-hidden shadow-2xs hover:shadow-md transition-all bg-white flex flex-col"
                          >
                            {/* Video Player / Poster */}
                            <div className="relative aspect-video bg-black flex items-center justify-center group">
                              <video src={vidUrl} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => setPreviewMedia({ type: 'video', url: vidUrl, title: vid.title || stove.name })}
                                className="absolute w-12 h-12 rounded-full bg-white/95 hover:bg-white text-[#DC2C2B] flex items-center justify-center shadow-xl transition-transform group-hover:scale-110 cursor-pointer"
                              >
                                <Play className="w-5 h-5 ml-0.5 fill-current" />
                              </button>
                              <div className="absolute bottom-2 right-2 bg-black/70 text-white text-[9px] font-mono px-1.5 py-0.5 rounded">
                                {(vid.size / (1024 * 1024)).toFixed(1)} MB
                              </div>
                            </div>

                            {/* Video Title */}
                            <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                              <span className="text-xs font-bold text-slate-800 truncate" title={vid.title}>
                                {vid.title || 'Demo Video'}
                              </span>
                            </div>

                            {/* Video Action Strip */}
                            <div className="p-2 bg-slate-50 flex items-center justify-between gap-1.5">
                              {/* Direct Download */}
                              <button
                                type="button"
                                onClick={() => triggerMediaDownload(vid.url, `${stove.modelCode || 'stove'}-demo.mp4`)}
                                className="flex-1 py-1 px-2 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold rounded-lg border border-slate-200 shadow-2xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                                title="Download video file directly"
                              >
                                <Download className="w-3.5 h-3.5 text-slate-600" />
                                <span>Download Video</span>
                              </button>

                              {/* WhatsApp Video Link */}
                              <button
                                type="button"
                                onClick={() => handleSendSingleMediaWhatsApp(vid.url, 'video')}
                                className="flex-1 py-1 px-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-lg border border-emerald-200 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                                title="Send video link to customer WhatsApp"
                              >
                                <Send className="w-3.5 h-3.5 text-emerald-600" />
                                <span>WhatsApp</span>
                              </button>

                              {/* Copy Link */}
                              <button
                                type="button"
                                onClick={() => handleCopyLink(vid.url)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                                title="Copy video link"
                              >
                                {copiedUrl === vid.url ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <p className="text-[11px] text-slate-500">
            {stove ? `${stove.name} • High-speed assets hosted on disk.` : ''}
          </p>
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
            className="fixed inset-0 z-[130] bg-black/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in select-none"
            onClick={() => setPreviewMedia(null)}
          >
            {/* Top Toolbar */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-50">
              <div className="flex items-center gap-2">
                <span className="bg-white/20 text-white text-xs font-bold px-3 py-1 rounded-full backdrop-blur-md border border-white/20">
                  {previewMedia.type === 'image' && stove?.images?.length > 1
                    ? `Photo ${previewMedia.index + 1} of ${stove.images.length}`
                    : previewMedia.type === 'video' ? 'Demo Video' : 'Photo Preview'}
                </span>
                <span className="text-white/80 text-xs font-semibold truncate max-w-xs sm:max-w-md hidden sm:inline">
                  {stove?.name}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerMediaDownload(previewMedia.url, `${stove?.modelCode || 'stove'}-photo.webp`);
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
            {previewMedia.type === 'image' && stove?.images?.length > 1 && (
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
            {previewMedia.type === 'image' && stove?.images?.length > 1 && (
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
              {previewMedia.type === 'image' && stove?.images?.length > 1 && (
                <div className="flex items-center gap-2 mt-3 p-1.5 bg-black/60 backdrop-blur-md rounded-xl border border-white/15 overflow-x-auto max-w-full">
                  {stove.images.map((img, idx) => {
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

export default StoveMediaViewerModal;
