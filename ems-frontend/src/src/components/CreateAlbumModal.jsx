import React, { useState, useRef } from 'react';
import API from '../services/api';
import { 
  X, 
  Upload, 
  Sparkles, 
  Image as ImageIcon, 
  Calendar, 
  Clock, 
  Trash2, 
  AlertCircle, 
  Check, 
  RefreshCw,
  Plus
} from 'lucide-react';

const FESTIVAL_PRESETS = [
  'Ayudha Pooja',
  'Diwali',
  'Pongal',
  'Tamil New Year',
  'Christmas',
  'New Year',
  'Annual Day',
  'Team Outing',
  'Company Milestone'
];

/**
 * Client-side image compression: generates lightweight Base64 JPEG data URL and File object
 */
const compressImage = (file, maxWidth = 1000, quality = 0.72) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);

        canvas.toBlob((blob) => {
          if (!blob) {
            resolve({ file, dataUrl });
            return;
          }
          const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, '.jpg'), {
            type: 'image/jpeg',
            lastModified: Date.now()
          });
          resolve({ file: compressedFile, dataUrl });
        }, 'image/jpeg', quality);
      };
      img.onerror = () => resolve({ file, dataUrl: e.target.result });
      img.src = e.target.result;
    };
    reader.onerror = () => resolve({ file, dataUrl: null });
    reader.readAsDataURL(file);
  });
};

const CreateAlbumModal = ({ isOpen, onClose, onAlbumCreated }) => {
  const fileInputRef = useRef(null);

  // Today's YYYY-MM-DD
  const todayStr = new Date().toISOString().split('T')[0];

  const [title, setTitle] = useState('');
  const [festivalName, setFestivalName] = useState('Ayudha Pooja');
  const [eventDate, setEventDate] = useState(todayStr);
  const [description, setDescription] = useState('');
  const [showPopup, setShowPopup] = useState(true);
  const [popupDurationDays, setPopupDurationDays] = useState(2);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleFilesSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setError(null);
    const newFiles = [];
    const newPreviews = [];

    for (const file of files) {
      try {
        const { file: compFile, dataUrl } = await compressImage(file);
        newFiles.push(compFile);
        newPreviews.push({
          file: compFile,
          previewUrl: dataUrl || URL.createObjectURL(compFile),
          dataUrl: dataUrl || '',
          name: file.name
        });
      } catch (err) {
        newFiles.push(file);
        newPreviews.push({
          file,
          previewUrl: URL.createObjectURL(file),
          dataUrl: '',
          name: file.name
        });
      }
    }

    setSelectedFiles(prev => [...prev, ...newFiles]);
    setFilePreviews(prev => [...prev, ...newPreviews]);
  };

  const handleRemovePhoto = (index) => {
    setSelectedFiles(prev => prev.filter((_, idx) => idx !== index));
    setFilePreviews(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please provide an album title.');
      return;
    }
    if (!eventDate) {
      setError('Please select the event date.');
      return;
    }
    if (selectedFiles.length === 0 && filePreviews.length === 0) {
      setError('Please upload at least one celebration photo.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      // Prepare Base64 photo list as bulletproof payload
      const base64List = filePreviews
        .filter(p => p.dataUrl)
        .map(p => ({
          url: p.dataUrl,
          caption: p.name ? p.name.replace(/\.[^/.]+$/, '') : '',
          uploadedAt: new Date()
        }));

      const primaryCover = base64List[0]?.url || '';

      let res = null;

      // 1. Try multipart upload with boundary handled automatically by Axios
      try {
        const formData = new FormData();
        formData.append('title', title.trim());
        formData.append('festivalName', festivalName.trim());
        formData.append('eventDate', eventDate);
        formData.append('description', description.trim());
        formData.append('showPopup', showPopup);
        formData.append('popupDurationDays', popupDurationDays);
        if (primaryCover) formData.append('coverImage', primaryCover);
        if (base64List.length > 0) formData.append('photosJson', JSON.stringify(base64List));

        selectedFiles.forEach((file) => {
          formData.append('photos', file);
        });

        // NOTE: DO NOT set manual 'Content-Type': 'multipart/form-data' here!
        // Leaving it out allows Axios & the browser to append the required boundary.
        res = await API.post('/memories', formData, {
          headers: {
            'x-skip-cache': 'true'
          }
        });
      } catch (uploadErr) {
        console.warn('Multipart upload failed, attempting pure JSON base64 fallback:', uploadErr.message);
        // 2. Direct JSON fallback if multipart was rejected by Nginx/proxy
        const jsonPayload = {
          title: title.trim(),
          festivalName: festivalName.trim(),
          eventDate,
          description: description.trim(),
          showPopup,
          popupDurationDays,
          coverImage: primaryCover,
          photosJson: base64List
        };

        res = await API.post('/memories', jsonPayload, {
          headers: {
            'Content-Type': 'application/json',
            'x-skip-cache': 'true'
          }
        });
      }

      if (onAlbumCreated && res?.data) {
        onAlbumCreated(res.data);
      }
      onClose();
    } catch (err) {
      console.error('Failed to create album:', err);
      setError(err.response?.data?.message || 'Failed to upload celebration album.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200/90 overflow-hidden">
        
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                Create Celebration Album
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Upload festival photos with 2-day welcome popup & gallery
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Album Title */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Album Title <span className="text-[#DC2C2B]">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ayudha Pooja 2026 Celebration"
              className="w-full text-xs font-semibold px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-slate-400 focus:outline-none transition-all"
            />
          </div>

          {/* Festival Presets */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Occasion / Festival Tag
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {FESTIVAL_PRESETS.map((tag) => (
                <button
                  type="button"
                  key={tag}
                  onClick={() => setFestivalName(tag)}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-all active:scale-95 ${
                    festivalName === tag
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={festivalName}
              onChange={(e) => setFestivalName(e.target.value)}
              placeholder="Or type custom festival/event name"
              className="w-full text-xs font-medium px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none"
            />
          </div>

          {/* Event Date */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Event Date <span className="text-[#DC2C2B]">*</span>
            </label>
            <div className="relative">
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full text-xs font-semibold px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Description / Celebration Note (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Team celebration at office with traditional pooja, sweets distribution & team moments."
              className="w-full text-xs font-medium px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-slate-400 focus:outline-none"
            />
          </div>

          {/* 2-Day Welcome Pop-up Toggle Card */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-xs font-bold text-slate-900">
                  Show Welcome Pop-up & Top Banner
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPopup}
                  onChange={(e) => setShowPopup(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-slate-900"></div>
              </label>
            </div>

            <p className="text-[11px] text-slate-500 font-medium">
              When enabled, a celebratory album story pop-up appears once per day upon opening the site, plus a top notification banner.
            </p>

            {showPopup && (
              <div className="flex items-center gap-2 pt-1 text-xs">
                <span className="font-semibold text-slate-800">Active duration:</span>
                <select
                  value={popupDurationDays}
                  onChange={(e) => setPopupDurationDays(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 focus:outline-none"
                >
                  <option value={1}>1 Day</option>
                  <option value={2}>2 Days (Recommended)</option>
                  <option value={3}>3 Days</option>
                  <option value={7}>7 Days (Festive Week)</option>
                </select>
                <span className="text-[11px] text-slate-500">from today</span>
              </div>
            )}
          </div>

          {/* Photo Upload Zone */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Upload Celebration Photos <span className="text-[#DC2C2B]">*</span>
              </label>
              <span className="text-[11px] font-bold text-slate-700">
                {selectedFiles.length} photo(s) selected
              </span>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              multiple
              accept="image/*"
              onChange={handleFilesSelect}
              className="hidden"
            />

            {/* Dropzone button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-slate-300 hover:border-slate-500 rounded-2xl p-5 text-center flex flex-col items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 transition-all cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-full bg-white text-slate-700 flex items-center justify-center shadow-xs border border-slate-200 group-hover:scale-105 transition-transform">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Click to select festival photos
                </p>
                <p className="text-[11px] text-slate-500 font-medium">
                  Select multiple photos (JPEG, PNG, WEBP). Photos auto-compressed for fast loading.
                </p>
              </div>
            </button>

            {/* Selected Images Grid */}
            {filePreviews.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-3">
                {filePreviews.map((item, idx) => (
                  <div key={idx} className="relative group rounded-xl overflow-hidden aspect-square border border-slate-200 shadow-2xs bg-slate-100">
                    <img
                      src={item.previewUrl}
                      alt={`Upload preview ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
                      title="Remove Photo"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 bg-slate-900 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs">
                        Cover
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || selectedFiles.length === 0}
            className="btn-brand text-xs px-5 py-2.5 rounded-xl font-extrabold flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Uploading Album...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Publish Celebration Album</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};

export default CreateAlbumModal;
