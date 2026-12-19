import React, { useState, useEffect, useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import API from '../services/api';
import { AuthContext } from '../context/AuthContext';
import { 
  Clock, 
  Upload, 
  CheckCircle2, 
  Image as ImageIcon, 
  AlertCircle, 
  RefreshCw, 
  LogOut as LogOutIcon, 
  Eye, 
  X, 
  History,
  FileImage,
  Building2,
  Check,
  Camera,
  MapPin,
  AlertTriangle,
  RotateCcw,
  Calendar,
  PartyPopper
} from 'lucide-react';
import AttendanceSplitCalendar from '../components/AttendanceSplitCalendar';

const EmployeeAttendance = () => {
  const { user } = useContext(AuthContext);

  const [todayData, setTodayData] = useState(null);
  const [history, setHistory] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' or 'table'
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Today's local date YYYY-MM-DD
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  // Check if today is a scheduled company holiday
  const todayHoliday = useMemo(() => {
    return (holidays || []).find(h => {
      const dStr = h.date?.includes('T') ? h.date.split('T')[0] : h.date;
      return dStr === todayStr;
    });
  }, [holidays, todayStr]);

  // File upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  // Location state
  const [location, setLocation] = useState(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState('');

  // Photo viewer modal state
  const [viewPhotoUrl, setViewPhotoUrl] = useState(null);

  // Confirmation & Revert states to prevent accidental checkout
  const [showCheckOutConfirm, setShowCheckOutConfirm] = useState(false);
  const [revertingCheckOut, setRevertingCheckOut] = useState(false);

  // Missed Attendance Regularization states
  const [isRegularizeModalOpen, setIsRegularizeModalOpen] = useState(false);
  const [myRegularizeRequests, setMyRegularizeRequests] = useState([]);
  const [regularizeForm, setRegularizeForm] = useState({
    date: '',
    checkInTime: '09:30 AM',
    checkOutTime: '06:30 PM',
    reason: 'Forgot to punch in',
    explanation: ''
  });
  const [regularizeSubmitting, setRegularizeSubmitting] = useState(false);
  const [regularizeError, setRegularizeError] = useState(null);
  const [regularizeSuccess, setRegularizeSuccess] = useState(null);

  const fetchMyRegularizeRequests = async () => {
    try {
      const res = await API.get('/attendance/my-regularization-requests');
      setMyRegularizeRequests(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.warn('Could not load regularization requests:', err.message);
    }
  };

  const fetchAttendanceData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [todayRes, historyRes, leavesRes, holidaysRes] = await Promise.all([
        API.get('/attendance/today'),
        API.get('/attendance/my-history'),
        API.get('/leaves/my', { headers: { 'x-skip-cache': 'true' } }).catch(() => ({ data: { leaves: [] } })),
        API.get('/holidays', { headers: { 'x-skip-cache': 'true' } }).catch(() => ({ data: [] }))
      ]);

      setTodayData(todayRes.data?.attendance || null);
      setHistory(historyRes.data || []);
      setLeaves(leavesRes.data?.leaves || []);
      const holidaysList = Array.isArray(holidaysRes.data)
        ? holidaysRes.data
        : (holidaysRes.data?.holidays || []);
      setHolidays(holidaysList);
      fetchMyRegularizeRequests();
    } catch (err) {
      console.error('Failed to fetch attendance data', err);
      setError('Unable to load attendance records. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getYesterdayStr = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const openRegularizeModal = (prefillDate = null) => {
    setRegularizeForm({
      date: prefillDate || getYesterdayStr(),
      checkInTime: '09:30 AM',
      checkOutTime: '06:30 PM',
      reason: 'Forgot to punch in',
      explanation: ''
    });
    setRegularizeError(null);
    setRegularizeSuccess(null);
    setIsRegularizeModalOpen(true);
  };

  const handleRegularizeSubmit = async (e) => {
    e.preventDefault();
    if (!regularizeForm.date) {
      setRegularizeError('Please select the date for which attendance was missed.');
      return;
    }
    try {
      setRegularizeSubmitting(true);
      setRegularizeError(null);
      const res = await API.post('/attendance/regularization-request', regularizeForm);
      setRegularizeSuccess(res.data?.message || 'Request submitted successfully!');
      fetchMyRegularizeRequests();
      setTimeout(() => {
        setIsRegularizeModalOpen(false);
        setRegularizeSuccess(null);
      }, 1800);
    } catch (err) {
      setRegularizeError(err.response?.data?.message || 'Failed to submit regularization request');
    } finally {
      setRegularizeSubmitting(false);
    }
  };

  useEffect(() => {
    fetchAttendanceData();
  }, []);

  const handleGetLocation = () => {
    setLocationLoading(true);
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      setLocationLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        
        let addressStr = '';
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3000);
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`, {
            signal: controller.signal,
            headers: { 'Accept-Language': 'en' }
          });
          clearTimeout(timer);
          const data = await res.json();
          if (data && data.display_name) {
            addressStr = data.display_name;
          }
        } catch (err) {
          console.warn("Geocoding fast-fallback:", err.message);
          addressStr = `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`;
        }

        setLocation({
          lat,
          lng,
          address: addressStr
        });
        setLocationLoading(false);
      },
      (error) => {
        setLocationError('Unable to retrieve location. Please grant permission in your browser settings.');
        setLocationLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const compressImage = (file, maxWidth = 1280, quality = 0.8) => {
    return new Promise((resolve) => {
      if (file.size < 300 * 1024) {
        resolve(file);
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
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

          canvas.toBlob((blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
              type: 'image/jpeg',
              lastModified: Date.now(),
            });
            resolve(compressedFile);
          }, 'image/jpeg', quality);
        };
        img.onerror = () => resolve(file);
        img.src = event.target.result;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    setError(null);

    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    const isImageExt = /\.(jpe?g|png|webp|heic|heif|avif|bmp|tiff?|gif|jfif|dng|svg)$/i.test(file.name || '');
    if (!mime.startsWith('image/') && !isImageExt) {
      setError('Invalid file format. Please select an image photo file (JPG, PNG, WEBP, HEIC, etc.).');
      return;
    }

    try {
      // Automatically compress client-side to JPEG for instant upload and viewing
      const optimizedFile = await compressImage(file);
      setSelectedFile(optimizedFile);
      const objectUrl = URL.createObjectURL(optimizedFile);
      setPreviewUrl(objectUrl);
    } catch (err) {
      setSelectedFile(file);
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl(objectUrl);
    }
  };

  const handleClearPhoto = () => {
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
  };

  const handleCheckInSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please select your Geo Tag photo to check in.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);

      const formData = new FormData();
      formData.append('photo', selectedFile);
      if (location) {
        formData.append('location', JSON.stringify(location));
      }

      const { data } = await API.post('/attendance/check-in', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setSuccessMsg('Attendance marked successfully!');
      setTodayData(data.attendance);
      handleClearPhoto();
      fetchAttendanceData();
    } catch (err) {
      console.error('Check-in error:', err);
      setError(err.response?.data?.message || 'Unable to upload attendance photo. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOutSubmit = async () => {
    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);
      const { data } = await API.post('/attendance/check-out', {
        location: location ? JSON.stringify(location) : null
      });
      setSuccessMsg('Checked out successfully!');
      setTodayData(data.attendance);
      setShowCheckOutConfirm(false);
      fetchAttendanceData();
    } catch (err) {
      console.error('Check-out error:', err);
      setError(err.response?.data?.message || 'Failed to check out. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevertCheckOut = async () => {
    try {
      setRevertingCheckOut(true);
      setError(null);
      setSuccessMsg(null);
      const { data } = await API.post('/attendance/revert-check-out');
      setSuccessMsg(data.message || 'Check-out reverted successfully! You are now marked as working.');
      setTodayData(data.attendance);
      fetchAttendanceData();
    } catch (err) {
      console.error('Revert check-out error:', err);
      setError(err.response?.data?.message || 'Failed to revert check-out. Please contact administrator.');
    } finally {
      setRevertingCheckOut(false);
    }
  };

  const openPhotoModal = (attendanceId) => {
    let token = '';
    try {
      const userInfo = JSON.parse(localStorage.getItem('userInfo') || '{}');
      token = userInfo.token || '';
    } catch (e) {}
    setViewPhotoUrl(`${API.defaults.baseURL || 'http://localhost:5000/api'}/attendance/photo/${attendanceId}?token=${token}&t=${Date.now()}`);
  };

  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  const formatTime = (dateStr) => {
    if (!dateStr) return 'N/A';
    return new Date(dateStr).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fade-in pb-28 sm:pb-12">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Daily Attendance Check-In</h1>
          <p className="text-sm text-slate-600 mt-1 font-medium">
            Submit Jio Tag verification photos and register daily attendance.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => openRegularizeModal()}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-900 border-2 border-slate-300 hover:border-[#DC2C2B] rounded-xl text-xs font-black shadow-xs transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
          >
            <Clock className="w-4 h-4 text-[#DC2C2B]" />
            <span>Forgot Attendance?</span>
            {myRegularizeRequests.filter(r => r.status === 'Pending').length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[9px] font-black">
                {myRegularizeRequests.filter(r => r.status === 'Pending').length} Pending
              </span>
            )}
          </button>

          <div className="inline-flex items-center gap-2 bg-white border border-slate-200/90 shadow-2xs px-4 py-2 rounded-xl text-xs font-semibold text-slate-800">
            <Clock className="w-4 h-4 text-slate-600" />
            <span>Today: <strong className="text-slate-900 font-bold">{todayFormatted}</strong></span>
          </div>
        </div>
      </div>

      {/* Global Alerts */}
      {error && (
        <div className="badge-danger w-full p-4 rounded-xl text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4.5 h-4.5 text-rose-600 shrink-0" />
            <span className="font-semibold">{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-400 hover:text-rose-800 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="badge-success w-full p-4 rounded-xl text-xs flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-800 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Holiday Notification Banner for Today */}
      {todayHoliday && (
        <div className="bg-gradient-to-r from-purple-50 via-purple-50/70 to-indigo-50/60 border border-purple-200/90 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs ring-4 ring-purple-100">
              <PartyPopper className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-extrabold text-sm sm:text-base text-purple-950">
                  Today is an Official Holiday: {todayHoliday.name}
                </h4>
                <span className="text-[10px] font-bold bg-purple-200/80 text-purple-900 px-2.5 py-0.5 rounded-full border border-purple-300/80">
                  {todayHoliday.type || 'Company Holiday'}
                </span>
              </div>
              <p className="text-xs text-purple-900/80 font-medium mt-0.5">
                {todayHoliday.description || 'Attendance check-in is optional today. You are excused from shift duty and will NOT be counted as absent.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Check-In / Status Card */}
      <div className="card-saas p-6 space-y-6 bg-white border border-slate-200/80 rounded-2xl shadow-sm">
        
        {/* Card Header Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
              Current Status
            </span>
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-tight inline-flex items-center gap-1.5 shadow-2xs ${
                todayData?.status === 'Present'
                  ? 'badge-success'
                  : todayData?.status === 'Checked Out'
                  ? 'badge-neutral'
                  : 'badge-warning'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  todayData?.status === 'Present'
                    ? 'bg-emerald-500 animate-pulse'
                    : todayData?.status === 'Checked Out'
                    ? 'bg-slate-400'
                    : 'bg-amber-500'
                }`}></span>
                {todayData ? todayData.status.toUpperCase() : 'NOT CHECKED IN'}
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
              Department
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200/90 shadow-2xs">
              <Building2 className="w-3.5 h-3.5 text-slate-600" />
              {user?.department || 'General'}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <RefreshCw className="w-8 h-8 animate-spin text-slate-700" />
          </div>
        ) : !todayData ? (
          /* Check In Form */
          <form onSubmit={handleCheckInSubmit} className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Geo Tag Attendance Photo</h3>
              <p className="text-xs text-slate-500 mt-1">
                Upload your Geo Tag photo from your device to complete check-in verification.
              </p>
            </div>

            {/* Hidden File Inputs - Always rendered so labels can trigger them from anywhere */}
            <input
              type="file"
              id="geo-tag-camera-input"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              type="file"
              id="geo-tag-photo-input"
              accept="image/*,.heic,.heif,.webp,.avif,.bmp,.tiff,.jpg,.jpeg,.png"
              onChange={handleFileChange}
              className="hidden"
            />

            {!location ? (
              <div className="border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-2xl p-6 sm:p-8 text-center bg-slate-50/50 hover:bg-slate-50 transition-colors space-y-4">
                <div className="w-16 h-16 bg-white rounded-2xl border border-slate-300 flex items-center justify-center mx-auto text-sky-600 shadow-sm">
                  <MapPin className="w-8 h-8" />
                </div>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900">Location Required</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto font-medium">
                    Please grant location access to continue with attendance check-in.
                  </p>
                </div>
                {locationError && (
                  <div className="text-xs text-rose-600 font-bold bg-rose-50 p-2 rounded-lg">
                    {locationError}
                  </div>
                )}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleGetLocation}
                    disabled={locationLoading}
                    className="btn-primary py-3.5 px-6 text-base sm:text-sm w-full sm:w-auto font-bold shadow-sm active:scale-[0.98] inline-flex items-center justify-center gap-2"
                  >
                    {locationLoading ? (
                      <RefreshCw className="w-5 h-5 text-white animate-spin" />
                    ) : (
                      <MapPin className="w-5 h-5 text-white" />
                    )}
                    {locationLoading ? 'Acquiring Location...' : 'Get My Location'}
                  </button>
                </div>
              </div>
            ) : !previewUrl ? (
              <div className="border-2 border-dashed border-emerald-300 bg-emerald-50/50 rounded-2xl p-6 sm:p-8 text-center transition-colors space-y-4">
                <div className="w-16 h-16 bg-white rounded-2xl border border-emerald-300 flex items-center justify-center mx-auto text-emerald-600 shadow-sm">
                  <Camera className="w-8 h-8" />
                </div>

                <div>
                  <h4 className="text-base font-extrabold text-slate-900">Location Acquired &bull; Take Photo</h4>
                  {location?.address ? (
                    <div className="mt-2.5 p-2 bg-emerald-100/50 rounded-lg border border-emerald-200/60 inline-block max-w-sm">
                      <p className="text-xs text-emerald-800 font-semibold leading-relaxed">
                        📍 {location.address}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto font-medium">
                      Tap below to open your camera app directly to take a live photo or select a saved photo file.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 max-w-md mx-auto">
                  <label
                    htmlFor="geo-tag-camera-input"
                    className="btn-primary py-3.5 text-base sm:text-sm cursor-pointer w-full flex items-center justify-center gap-2 font-bold shadow-sm active:scale-[0.98]"
                  >
                    <Camera className="w-5 h-5 text-white" />
                    Open Camera App
                  </label>

                  <label
                    htmlFor="geo-tag-photo-input"
                    className="btn-secondary py-3.5 text-base sm:text-sm cursor-pointer w-full flex items-center justify-center gap-2 font-bold shadow-sm active:scale-[0.98]"
                  >
                    <Upload className="w-5 h-5 text-slate-600" />
                    Select Gallery Photo
                  </label>
                </div>
              </div>
            ) : (
              <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4.5 h-4.5 text-emerald-400" />
                    <span className="text-xs font-semibold text-slate-200">Selected Photo Preview</span>
                  </div>
                  <span className="text-xs font-mono text-slate-400 bg-slate-800 px-2.5 py-1 rounded-lg truncate max-w-[200px]">
                    {selectedFile?.name}
                  </span>
                </div>

                <div className="flex justify-center bg-black/50 p-3 rounded-xl max-h-[320px]">
                  <img
                    src={previewUrl}
                    alt="Jio Tag Attendance Preview"
                    className="max-h-[300px] w-auto object-contain rounded-lg"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-slate-400">Original image untouched</span>
                  <div className="flex gap-2 w-full sm:w-auto">
                    <label
                      htmlFor="geo-tag-photo-input"
                      className="text-xs bg-slate-800 hover:bg-slate-700 text-white hover:text-white border border-slate-700 hover:border-slate-500 font-extrabold py-2 px-3.5 rounded-xl transition-all flex-1 sm:flex-none justify-center cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Pick Another
                    </label>
                    <label
                      htmlFor="geo-tag-camera-input"
                      className="btn-primary text-xs flex-1 sm:flex-none justify-center cursor-pointer flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5 text-white" />
                      Retake Photo
                    </label>
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !selectedFile}
              className="btn-primary text-sm w-full py-3.5 rounded-xl flex items-center justify-center gap-2 font-bold shadow-xs hover:shadow-md transition-all active:scale-[0.99]"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Uploading & Checking In...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-emerald-300" />
                  Upload & Check In
                </>
              )}
            </button>
          </form>
        ) : (
          /* Checked In State */
          <div className="space-y-6">
            
            {/* Attendance Verified Banner */}
            <div className="bg-white border border-slate-200/90 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200/90 flex items-center justify-center shrink-0 shadow-2xs ring-4 ring-emerald-50/70">
                  <Check className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-slate-900">Attendance Marked Successfully</h4>
                  <p className="text-xs text-slate-600 font-medium mt-0.5">Check-in registered and verified on Google Drive cloud storage.</p>
                  {todayData?.location?.address && (
                    <div className="flex items-center gap-1.5 mt-2 text-slate-800 bg-slate-50 py-1 px-2.5 rounded-md border border-slate-200/90 inline-flex max-w-lg shadow-2xs font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-px" />
                      <span className="text-[11px] font-medium leading-tight whitespace-normal break-words">{todayData.location.address}</span>
                    </div>
                  )}
                </div>
              </div>

              <button
                onClick={() => openPhotoModal(todayData._id)}
                className="btn-secondary text-xs bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200/90 shrink-0 font-semibold shadow-2xs px-3 py-1.5 rounded-lg"
              >
                <Eye className="w-3.5 h-3.5 text-slate-600" />
                View Photo
              </button>
            </div>

            {/* Time Metrics Grid - 3 Column Side-by-Side Grid on Mobile */}
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              
              {/* Check In Time */}
              <div className="p-3 sm:p-4 bg-white border border-slate-200/90 rounded-xl space-y-1 shadow-2xs min-w-0">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block truncate">Check In Time</span>
                <p className="text-sm sm:text-base font-bold text-slate-900 tabular-nums truncate">
                  {formatTime(todayData.checkIn)}
                </p>
              </div>

              {/* Check Out Time */}
              <div className="p-3 sm:p-4 bg-white border border-slate-200/90 rounded-xl space-y-1 shadow-2xs min-w-0">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block truncate">Check Out Time</span>
                <p className="text-sm sm:text-base font-bold text-slate-800 tabular-nums truncate">
                  {todayData.checkOut ? formatTime(todayData.checkOut) : '-- : --'}
                </p>
                {todayData.checkOut && (todayData.isAutoCheckOut || todayData.checkOutLocation?.address?.includes('Auto Checked Out')) && (
                  <span className="inline-block text-[10px] font-semibold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 shadow-2xs">
                    Auto (8:00 PM)
                  </span>
                )}
              </div>

              {/* Total Working Hours */}
              <div className="p-3 sm:p-4 bg-white border border-slate-200/90 rounded-xl space-y-1 shadow-2xs min-w-0">
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block truncate">Working Hours</span>
                {todayData.workingHours ? (
                  <p className="text-sm sm:text-base font-bold text-slate-900 tabular-nums truncate">
                    {todayData.workingHours}
                  </p>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/25 mt-0.5 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                    <span className="truncate">In Progress</span>
                  </div>
                )}
              </div>

            </div>

            {/* Check Out Action Button */}
            {!todayData.checkOut ? (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowCheckOutConfirm(true)}
                  disabled={submitting}
                  className="w-full bg-[#DC2C2B] hover:bg-[#B91C1C] text-white text-xs font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-xs transition-all active:scale-[0.99]"
                >
                  <LogOutIcon className="w-4 h-4 text-white" />
                  <span>Check Out Now</span>
                </button>
              </div>
            ) : (
              /* Already Checked Out - Support Accidental Checkout Revert */
              <div className="pt-2 space-y-2.5">
                <div className="p-4 rounded-2xl bg-amber-50/90 border-2 border-amber-300 text-center space-y-2.5 shadow-xs">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-200/80 text-amber-950 font-black text-xs uppercase tracking-wider border border-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-800" />
                    <span>Accidental Check-Out?</span>
                  </div>
                  <p className="text-xs text-slate-700 font-bold leading-relaxed max-w-sm mx-auto">
                    If you checked out by mistake and are still on duty, you can resume your shift immediately:
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={handleRevertCheckOut}
                      disabled={revertingCheckOut}
                      className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-xl shadow-sm transition-all hover:scale-105 active:scale-95 inline-flex items-center justify-center gap-2"
                    >
                      {revertingCheckOut ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                          <span>Resuming Shift...</span>
                        </>
                      ) : (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                          <span>Undo Check-Out & Keep Working</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}
      </div>

      {/* Attendance History Section with Calendar & Table Switcher */}
      <div className="card-saas p-3.5 sm:p-6 space-y-4 sm:space-y-5 bg-white border border-slate-200/80 rounded-2xl shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3 sm:pb-4">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 sm:w-5 sm:h-5 text-slate-700 shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">Attendance Records</h3>
              <p className="text-[11px] sm:text-xs text-slate-500 font-medium">Monthly split calendar & detailed shift logs</p>
            </div>
          </div>

          {/* View Mode Toggle: Calendar View vs Detailed Table */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 w-full sm:w-auto shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 text-[#DC2C2B]" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5 text-slate-600" />
              <span>Audit Table</span>
            </button>
          </div>
        </div>

        {/* Calendar View Mode (Option 2) */}
        {viewMode === 'calendar' ? (
          <AttendanceSplitCalendar
            history={history}
            todayData={todayData}
            leaves={leaves}
            holidays={holidays}
            joiningDate={user?.joiningDate}
            onViewPhoto={openPhotoModal}
            onCheckInClick={() => {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRequestRegularize={(dateStr) => openRegularizeModal(dateStr)}
          />
        ) : (
          /* Table View Mode */
          history.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">No historical attendance records found.</p>
          ) : (
            <div>
              {/* Desktop Table View */}
              <div className="hidden md:block table-saas-container">
                <table className="table-saas">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Check In</th>
                      <th>Check Out</th>
                      <th>Hours</th>
                      <th>Location</th>
                      <th className="text-right">Photo Audit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((record) => (
                      <tr key={record._id}>
                        <td className="font-extrabold text-slate-900 font-mono text-xs">{record.date}</td>
                        <td>
                          <span className={record.status === 'Present' ? 'badge-success' : 'badge-neutral'}>
                            <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                            {record.status}
                          </span>
                        </td>
                        <td className="font-mono text-xs font-bold text-emerald-700">{formatTime(record.checkIn)}</td>
                        <td className="font-mono text-xs text-slate-700 font-bold">
                          {formatTime(record.checkOut)}
                          {(record.isAutoCheckOut || record.checkOutLocation?.address?.includes('Auto Checked Out')) && (
                            <span className="ml-1 text-[9px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                              Auto
                            </span>
                          )}
                        </td>
                        <td className="font-mono text-slate-900 font-bold text-xs">{record.workingHours || '-'}</td>
                        <td>
                          {record.location?.lat ? (
                            <a
                              href={`https://www.google.com/maps?q=${record.location.lat},${record.location.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-start gap-1 text-slate-800 hover:text-indigo-600 transition-colors font-medium text-xs max-w-xs"
                            >
                              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-500" />
                              <span className="truncate" title={record.location.address || 'Map'}>
                                {record.location.address || 'Map Location'}
                              </span>
                            </a>
                          ) : (
                            <span className="text-slate-400 text-xs italic">Location not tagged</span>
                          )}
                        </td>
                        <td className="text-right">
                          <button
                            onClick={() => openPhotoModal(record._id)}
                            className="inline-flex items-center gap-1.5 text-xs py-1.5 px-3 bg-white hover:bg-slate-50 text-slate-800 font-bold border border-slate-200 hover:border-slate-300 rounded-xl shadow-xs transition-all"
                          >
                            <Eye className="w-3.5 h-3.5 text-slate-600" />
                            Audit Photo
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Responsive Stacked Card View (Zero Horizontal Scroll!) */}
              <div className="block md:hidden space-y-3">
                {history.map((record) => (
                  <div key={record._id} className="p-3.5 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900 font-mono">{record.date}</span>
                      <span className={record.status === 'Present' ? 'badge-success text-[11px]' : 'badge-neutral text-[11px]'}>
                        {record.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-white p-2.5 rounded-lg border border-slate-200/60">
                      <div>
                        <span className="text-[10px] text-slate-600 font-bold uppercase block">Check In</span>
                        <span className="font-bold text-slate-900 font-mono text-[11px]">{formatTime(record.checkIn)}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-600 font-bold uppercase block">Check Out</span>
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="font-mono text-slate-700 font-semibold text-[11px]">{formatTime(record.checkOut)}</span>
                          {(record.isAutoCheckOut || record.checkOutLocation?.address?.includes('Auto Checked Out')) && (
                            <span className="text-[8px] font-bold text-amber-800 bg-amber-50 px-1 rounded border border-amber-200">
                              Auto
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-600 font-bold uppercase block">Hours</span>
                        <span className="font-bold text-emerald-800 font-mono text-[11px]">{record.workingHours || '-'}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        onClick={() => openPhotoModal(record._id)}
                        className="btn-secondary text-xs w-full py-2 flex items-center justify-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-600" />
                        View Photo Evidence
                      </button>
                      {record.location?.lat && (
                        <a
                          href={`https://www.google.com/maps?q=${record.location.lat},${record.location.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary text-xs w-full py-2 flex items-center justify-center gap-1.5 text-sky-700 bg-sky-50 border-sky-200/60 hover:bg-sky-100 h-auto whitespace-normal break-words px-2 text-center leading-tight"
                          title={record.location.address || 'View GPS Location'}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{record.location.address || 'View GPS Location'}</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </div>

      {/* Missed Attendance Regularization Requests Tracker */}
      {myRegularizeRequests && myRegularizeRequests.length > 0 && (
        <div className="card-saas p-4 sm:p-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#DC2C2B]" />
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                My Missed Attendance Requests ({myRegularizeRequests.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => openRegularizeModal()}
              className="text-xs font-black text-[#DC2C2B] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <span>+ New Request</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {myRegularizeRequests.map((req) => (
              <div key={req._id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-slate-900">
                      Date: {req.date}
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                      {req.checkInTime} → {req.checkOutTime}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      req.status === 'Approved'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                        : req.status === 'Pending'
                        ? 'bg-amber-50 text-amber-900 border border-amber-300'
                        : 'bg-rose-50 text-rose-800 border border-rose-300'
                    }`}>
                      {req.status === 'Approved' ? 'Approved • Marked Present' : req.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-medium">
                    <strong className="text-slate-800">Reason:</strong> {req.reason}
                    {req.explanation ? ` — "${req.explanation}"` : ''}
                  </p>
                  {req.adminRemarks && (
                    <p className="text-[11px] text-slate-500 font-semibold bg-slate-50 p-1.5 rounded-lg border border-slate-200/60 inline-block">
                      <strong>Admin Remarks:</strong> {req.adminRemarks}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <span className="text-[10px] font-semibold text-slate-400 block">
                    Requested on {new Date(req.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Photo Viewer Modal */}
      {viewPhotoUrl && createPortal(
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-lg w-full relative space-y-4 shadow-xl my-auto animate-fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <FileImage className="w-5 h-5 text-slate-700" />
                <div>
                  <h4 className="font-bold text-slate-900 text-base">Check-In Photo Evidence</h4>
                  <p className="text-xs text-slate-500">Verification snapshot recorded during check-in</p>
                </div>
              </div>
              <button
                onClick={() => setViewPhotoUrl(null)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-900 p-3 rounded-xl flex items-center justify-center min-h-[300px]">
              <img
                src={viewPhotoUrl}
                alt="Attendance Evidence"
                className="max-h-[440px] w-auto object-contain rounded-lg"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300" fill="%230f172a"><rect width="400" height="300" rx="12" fill="%230f172a"/><text x="200" y="150" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="%2394a3b8">Photo Evidence Not Available</text></svg>';
                }}
              />
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setViewPhotoUrl(null)}
                className="btn-secondary text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Confirmation Modal to Prevent Accidental Check-Out */}
      {showCheckOutConfirm && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
          onClick={() => !submitting && setShowCheckOutConfirm(false)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full relative space-y-4 shadow-xl my-auto animate-fade-in"
            onClick={e => e.stopPropagation()}
          >
            {/* Header Icon & Title */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Confirm Shift Check-Out
                  </h3>
                  <p className="text-xs text-slate-500">
                    Conclude your working shift for today
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setShowCheckOutConfirm(false)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Shift Summary Box */}
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Today's Shift</span>
                <span className="font-bold text-slate-900">{todayFormatted}</span>
              </div>
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">Check-In Recorded</span>
                <span className="font-mono font-bold text-emerald-700">{formatTime(todayData?.checkIn)}</span>
              </div>
              <p className="text-[11px] font-medium text-slate-600 leading-relaxed pt-1">
                Checking out now marks your working shift as completed for the day. If you clicked by accident, select <strong>No, Keep Working</strong>.
              </p>
            </div>

            {/* Modal Actions: YES / NO */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowCheckOutConfirm(false)}
                className="btn-secondary text-xs"
              >
                No, Keep Working
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={handleCheckOutSubmit}
                className="btn-danger text-xs flex items-center justify-center gap-1.5"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <LogOutIcon className="w-3.5 h-3.5" />
                    <span>Yes, Check Out</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Missed Attendance / Forgot Punch Request Modal */}
      {isRegularizeModalOpen && createPortal(
        <div 
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
          onClick={() => !regularizeSubmitting && setIsRegularizeModalOpen(false)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full relative shadow-2xl my-auto animate-fade-in overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-gradient-to-r from-red-50/60 to-slate-50/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100/80 flex items-center justify-center text-[#DC2C2B] shrink-0 border border-red-200">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Forgot Attendance Request
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Submit missed check-in for Admin approval & present mark
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={regularizeSubmitting}
                onClick={() => setIsRegularizeModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-white rounded-lg border border-slate-200/80 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleRegularizeSubmit} className="p-5 space-y-4">
              {regularizeError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{regularizeError}</span>
                </div>
              )}

              {regularizeSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{regularizeSuccess}</span>
                </div>
              )}

              {/* Target Date */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>Missed Date <span className="text-rose-500">*</span></span>
                </label>
                <input
                  type="date"
                  required
                  max={new Date().toISOString().split('T')[0]}
                  value={regularizeForm.date}
                  onChange={(e) => setRegularizeForm({ ...regularizeForm, date: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
                />
              </div>

              {/* Timing In / Out */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Check-In Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 09:30 AM"
                    value={regularizeForm.checkInTime}
                    onChange={(e) => setRegularizeForm({ ...regularizeForm, checkInTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Check-Out Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 06:30 PM"
                    value={regularizeForm.checkOutTime}
                    onChange={(e) => setRegularizeForm({ ...regularizeForm, checkOutTime: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
                  />
                </div>
              </div>

              {/* Reason Dropdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Reason for Missed Punch <span className="text-rose-500">*</span>
                </label>
                <select
                  value={regularizeForm.reason}
                  onChange={(e) => setRegularizeForm({ ...regularizeForm, reason: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all"
                >
                  <option value="Forgot to punch in">Forgot to punch in / out</option>
                  <option value="Technical / Network issue">Technical / Network issue</option>
                  <option value="On Duty / Client visit">On Duty / Client visit</option>
                  <option value="Camera / Biometric failure">Camera / Biometric failure</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Explanation textarea */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Detailed Explanation
                </label>
                <textarea
                  rows={3}
                  placeholder="Provide brief details for Admin review..."
                  value={regularizeForm.explanation}
                  onChange={(e) => setRegularizeForm({ ...regularizeForm, explanation: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-[#DC2C2B] transition-all resize-none"
                />
              </div>

              {/* Note / Info */}
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
                ℹ️ <strong>Note:</strong> Once approved by the Admin, this date will instantly be marked as <strong>Present</strong> with your requested shift hours across all attendance reports & calendars.
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={regularizeSubmitting}
                  onClick={() => setIsRegularizeModalOpen(false)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={regularizeSubmitting}
                  className="px-4 py-2 bg-[#DC2C2B] hover:bg-[#b82221] text-white rounded-xl text-xs font-black shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {regularizeSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Submit Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

export default EmployeeAttendance;
