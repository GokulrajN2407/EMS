import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { STOVE_PRODUCTS } from '../constants/stoveProducts';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  MapPin,
  RefreshCw,
  Wrench,
  ExternalLink
} from 'lucide-react';

const TOKEN_KEY = 'ems_welder_token';
const WELDER_KEY = 'ems_welder_info';

const getApiBaseUrl = () => {
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:5006/api';
  }
  return import.meta.env.VITE_API_URL || 'https://api.thesmgroups.com/api';
};

const getFilesBaseUrl = () => getApiBaseUrl().replace(/\/api\/?$/, '');

const formatTime = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const formatDuration = (mins) => {
  const m = Math.max(0, Math.round(Number(mins || 0)));
  if (!m) return '0m';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
};

const formatElapsed = (startIso, nowMs) => {
  if (!startIso) return '00:00:00';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startIso).getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
};

const WelderSelfPortalPage = () => {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [welder, setWelder] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(WELDER_KEY) || 'null');
    } catch {
      return null;
    }
  });

  // Login form state
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  // Portal state
  const [today, setToday] = useState('');
  const [attendance, setAttendance] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  // Action photo & GPS state
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [coords, setCoords] = useState({ lat: null, lng: null, address: '' });
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const fileRef = useRef(null);

  // Daily Stove Work Photo state
  const [stoveModel, setStoveModel] = useState('');
  const [stovePhotoFile, setStovePhotoFile] = useState(null);
  const [stovePhotoPreview, setStovePhotoPreview] = useState('');
  const [stoveNote, setStoveNote] = useState('');
  const [uploadingStove, setUploadingStove] = useState(false);
  const stoveFileRef = useRef(null);

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${token}`
  }), [token]);

  const handleLogout = useCallback((silent = false) => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(WELDER_KEY);
    setToken('');
    setWelder(null);
    setAttendance(null);
    setRecent([]);
    setPhotoFile(null);
    setPhotoPreview('');
    if (!silent) toast.success('Signed out');
  }, []);

  const captureLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocError('GPS not supported on this device');
      return;
    }
    setLocLoading(true);
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng, address: `${lat}, ${lng}` });
        setLocLoading(false);
      },
      (err) => {
        setLocLoading(false);
        setLocError(err.code === 1 ? 'Location permission denied. Enable GPS to attach location.' : 'Unable to fetch GPS location.');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  }, []);

  const fetchToday = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const res = await axios.get(`${getApiBaseUrl()}/welders/self/today`, { headers: authHeaders() });
      setToday(res.data.today || '');
      setAttendance(res.data.attendance || null);
      setRecent(res.data.recent || []);
      if (res.data.welder) {
        setWelder(res.data.welder);
        localStorage.setItem(WELDER_KEY, JSON.stringify(res.data.welder));
      }
    } catch (err) {
      if (err.response?.status === 401) {
        toast.error('Session expired. Please sign in again.');
        handleLogout(true);
      } else {
        toast.error(err.response?.data?.message || 'Failed to load attendance');
      }
    } finally {
      setLoadingData(false);
    }
  }, [token, authHeaders, handleLogout]);

  useEffect(() => {
    if (token) {
      fetchToday();
      captureLocation();
    }
  }, [token, fetchToday, captureLocation]);

  // Live running timer while checked in
  useEffect(() => {
    if (!attendance?.checkInAt || attendance?.checkOutAt) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [attendance?.checkInAt, attendance?.checkOutAt]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!phoneInput.trim() || !passwordInput) {
      toast.error('Enter your phone number and password');
      return;
    }
    setLoggingIn(true);
    try {
      const res = await axios.post(`${getApiBaseUrl()}/welders/auth/login`, {
        loginId: phoneInput.trim(),
        password: passwordInput
      });
      localStorage.setItem(TOKEN_KEY, res.data.token);
      localStorage.setItem(WELDER_KEY, JSON.stringify(res.data.welder));
      setToken(res.data.token);
      setWelder(res.data.welder);
      setPasswordInput('');
      toast.success(`வணக்கம், ${res.data.welder.nameTamil || res.data.welder.name}!`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    if (!coords.lat) captureLocation();
  };

  const handleSubmitPunch = async (mode) => {
    if (!photoFile) {
      toast.error(`Please take or select a ${mode === 'in' ? 'Check-In' : 'Check-Out'} photo first`);
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('photo', photoFile);
      if (coords.lat !== null) fd.append('lat', String(coords.lat));
      if (coords.lng !== null) fd.append('lng', String(coords.lng));
      if (coords.address) fd.append('address', coords.address);

      const endpoint = mode === 'in' ? 'check-in' : 'check-out';
      await axios.post(`${getApiBaseUrl()}/welders/self/${endpoint}`, fd, {
        headers: { ...authHeaders(), 'Content-Type': 'multipart/form-data' }
      });

      toast.success(mode === 'in' ? 'Check-In saved!' : 'Check-Out saved!');
      setPhotoFile(null);
      setPhotoPreview('');
      if (fileRef.current) fileRef.current.value = '';
      await fetchToday();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save attendance');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStovePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStovePhotoFile(file);
    setStovePhotoPreview(URL.createObjectURL(file));
  };

  const handleUploadStovePhoto = async () => {
    if (!stoveModel) {
      toast.error('Please select which stove model you worked on');
      return;
    }
    if (!stovePhotoFile) {
      toast.error('Select or capture today\'s stove work photo first');
      return;
    }
    setUploadingStove(true);
    try {
      const fd = new FormData();
      fd.append('photo', stovePhotoFile);
      fd.append('stoveModel', stoveModel);
      if (stoveNote.trim()) fd.append('note', stoveNote.trim());
      await axios.post(`${getApiBaseUrl()}/welders/self/stove-photo`, fd, {
        headers: { ...authHeaders(), 'Content-Type': 'multipart/form-data' }
      });
      toast.success('Stove photo uploaded!');
      setStoveModel('');
      setStovePhotoFile(null);
      setStovePhotoPreview('');
      setStoveNote('');
      if (stoveFileRef.current) stoveFileRef.current.value = '';
      await fetchToday();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload stove photo');
    } finally {
      setUploadingStove(false);
    }
  };

  // --- LOGIN VIEW ---
  if (!token) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white border border-slate-300 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-slate-900 px-6 py-5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-500 flex items-center justify-center">
                <Wrench className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold leading-tight">Welder Attendance</h1>
                <p className="text-xs text-slate-300">SM Groups • Check-In / Check-Out</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleLogin} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Phone Number (Login ID)
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="Enter your phone number"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900 text-slate-900"
                autoComplete="username"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900 text-slate-900"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition"
            >
              {loggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
              Sign In
            </button>

            <p className="text-[11px] text-slate-500 text-center pt-1">
              Password marandhuruchina Admin-a contact pannunga.
            </p>
          </form>
        </div>
      </div>
    );
  }

  const hasCheckedIn = Boolean(attendance?.checkInAt);
  const hasCheckedOut = Boolean(attendance?.checkOutAt);
  const filesBase = getFilesBaseUrl();

  return (
    <div className="min-h-screen bg-slate-100 pb-10">
      {/* Top Bar */}
      <header className="bg-slate-900 text-white sticky top-0 z-20 border-b border-slate-800">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-sm font-bold truncate">{welder?.nameTamil || welder?.name || 'Welder'}</h1>
            <p className="text-[11px] text-slate-300">{welder?.phone || welder?.loginId}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchToday}
              className="p-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => handleLogout(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 pt-4 space-y-4">
        {/* Today Status Summary */}
        <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Today</p>
              <p className="text-base font-bold text-slate-900">
                {today
                  ? new Date(`${today}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
                  : 'Loading...'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                hasCheckedOut
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : hasCheckedIn
                  ? 'bg-blue-50 text-blue-800 border-blue-300'
                  : 'bg-amber-50 text-amber-800 border-amber-300'
              }`}
            >
              {hasCheckedOut ? 'Completed' : hasCheckedIn ? 'Checked In' : 'Not Checked In'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-200">
            <div className="text-center p-2 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">In</p>
              <p className="text-xs font-bold text-slate-900 mt-0.5">{formatTime(attendance?.checkInAt)}</p>
            </div>
            <div className="text-center p-2 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Out</p>
              <p className="text-xs font-bold text-slate-900 mt-0.5">{formatTime(attendance?.checkOutAt)}</p>
            </div>
            <div className="text-center p-2 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-[10px] font-semibold text-slate-500 uppercase">Hours</p>
              <p className="text-xs font-bold text-emerald-700 mt-0.5 font-mono">
                {hasCheckedOut
                  ? formatDuration(attendance?.workingMinutes)
                  : hasCheckedIn
                  ? formatElapsed(attendance.checkInAt, nowMs)
                  : '—'}
              </p>
            </div>
          </div>

          {/* Saved Photos & Location Links */}
          {(attendance?.checkInPhotoUrl || attendance?.checkOutPhotoUrl) && (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
              {attendance?.checkInPhotoUrl && (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                  <img
                    src={`${filesBase}${attendance.checkInPhotoUrl}`}
                    alt="Check-In"
                    className="w-full h-24 object-cover"
                  />
                  <div className="px-2 py-1 flex items-center justify-between text-[10px] text-slate-700 font-medium">
                    <span>In: {formatTime(attendance.checkInAt)}</span>
                    {attendance.checkInLat && attendance.checkInLng && (
                      <a
                        href={`https://maps.google.com/?q=${attendance.checkInLat},${attendance.checkInLng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 hover:underline flex items-center gap-0.5"
                      >
                        Map <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}
              {attendance?.checkOutPhotoUrl && (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                  <img
                    src={`${filesBase}${attendance.checkOutPhotoUrl}`}
                    alt="Check-Out"
                    className="w-full h-24 object-cover"
                  />
                  <div className="px-2 py-1 flex items-center justify-between text-[10px] text-slate-700 font-medium">
                    <span>Out: {formatTime(attendance.checkOutAt)}</span>
                    {attendance.checkOutLat && attendance.checkOutLng && (
                      <a
                        href={`https://maps.google.com/?q=${attendance.checkOutLat},${attendance.checkOutLng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 hover:underline flex items-center gap-0.5"
                      >
                        Map <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Card: Check-In or Check-Out */}
        {!hasCheckedOut ? (
          <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-slate-700" />
              {!hasCheckedIn ? 'Step 1: Check-In with Photo & Location' : 'Step 2: Check-Out with Photo & Location'}
            </h2>

            {/* GPS Location Row */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className={`w-4 h-4 shrink-0 ${coords.lat ? 'text-emerald-600' : 'text-amber-600'}`} />
                {locLoading ? (
                  <span className="text-slate-600">Fetching GPS location...</span>
                ) : coords.lat ? (
                  <a
                    href={`https://maps.google.com/?q=${coords.lat},${coords.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-slate-800 font-medium truncate hover:underline"
                  >
                    {coords.lat}, {coords.lng}
                  </a>
                ) : (
                  <span className="text-amber-700 truncate">{locError || 'Location not captured'}</span>
                )}
              </div>
              <button
                type="button"
                onClick={captureLocation}
                className="text-[11px] font-semibold text-blue-700 hover:underline shrink-0"
              >
                Retry
              </button>
            </div>

            {/* Photo Picker (NO capture attr -> allows Camera OR Gallery on mobile) */}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
              id="welder-self-photo-input"
            />
            <label
              htmlFor="welder-self-photo-input"
              className="block border-2 border-dashed border-slate-300 hover:border-slate-500 rounded-xl p-3 text-center cursor-pointer transition bg-slate-50"
            >
              {photoPreview ? (
                <div className="space-y-2">
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="w-full max-h-56 object-contain rounded-lg mx-auto"
                  />
                  <span className="inline-block text-xs font-semibold text-blue-700">Tap to change photo</span>
                </div>
              ) : (
                <div className="py-5 space-y-1.5">
                  <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">
                    Tap to Take or Upload Photo
                  </p>
                  <p className="text-[11px] text-slate-500">Camera or Gallery supported</p>
                </div>
              )}
            </label>

            <button
              type="button"
              disabled={submitting || !photoFile}
              onClick={() => handleSubmitPunch(hasCheckedIn ? 'out' : 'in')}
              className={`w-full py-3 rounded-lg text-white text-sm font-bold flex items-center justify-center gap-2 transition disabled:opacity-50 ${
                hasCheckedIn
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {hasCheckedIn ? 'Submit Check-Out' : 'Submit Check-In'}
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex items-center gap-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-900">Today's attendance completed!</p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Total working time: <strong>{formatDuration(attendance?.workingMinutes)}</strong>
              </p>
            </div>
          </div>
        )}

        {/* Today's Stove Work Photo Upload */}
        <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Today&apos;s Stove Work Photo</h3>
              <p className="text-[11px] text-slate-600">
                Upload a photo of the stove you worked on today
              </p>
            </div>
            {attendance?.photoUrl2 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-[10px] font-bold text-emerald-800 shrink-0">
                Uploaded ✓
              </span>
            )}
          </div>

          {stovePhotoPreview ? (
            <img
              src={stovePhotoPreview}
              alt="Stove work preview"
              className="w-full max-h-56 object-cover rounded-lg border border-slate-300"
            />
          ) : attendance?.photoUrl2 ? (
            <img
              src={attendance.photoUrl2.startsWith('http') ? attendance.photoUrl2 : `${getApiBaseUrl().replace(/\/api\/?$/, '')}${attendance.photoUrl2}`}
              alt="Uploaded stove work"
              className="w-full max-h-56 object-cover rounded-lg border border-slate-300"
            />
          ) : null}

          <input
            ref={stoveFileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleStovePhotoChange}
            className="hidden"
          />

          <select
            value={stoveModel}
            onChange={(e) => setStoveModel(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-400 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-slate-700"
          >
            <option value="">-- Choose Stove Model * --</option>
            {STOVE_PRODUCTS.map((sp) => (
              <option key={sp.id} value={sp.modelCode ? `${sp.modelCode} — ${sp.shortName}` : sp.shortName}>
                {sp.modelCode ? `${sp.modelCode} · ${sp.shortName}` : sp.shortName}
              </option>
            ))}
            <option value="Other Stove">Other Stove</option>
          </select>

          <input
            type="text"
            value={stoveNote}
            onChange={(e) => setStoveNote(e.target.value)}
            placeholder="Optional qty / remark (e.g. 2 pcs welding done)"
            className="w-full px-3 py-2 rounded-lg border border-slate-400 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-slate-700"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => stoveFileRef.current?.click()}
              className="py-2.5 px-3 rounded-lg border border-slate-400 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {stovePhotoPreview || attendance?.photoUrl2 ? 'Retake Photo' : 'Take Stove Photo'}
            </button>

            <button
              type="button"
              disabled={uploadingStove || !stovePhotoFile || !stoveModel}
              onClick={handleUploadStovePhoto}
              className="py-2.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {uploadingStove ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Upload Stove
            </button>
          </div>
        </div>

        {/* Recent 7 Days History */}
        <div className="bg-white border border-slate-300 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-600" />
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">Recent Attendance</h3>
          </div>
          {recent.length === 0 ? (
            <p className="p-4 text-xs text-slate-500 text-center">No recent records yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {recent.map((r) => (
                <div key={r._id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{r.date}</p>
                    <p className="text-[11px] text-slate-500">
                      {r.checkInAt ? `In ${formatTime(r.checkInAt)}` : 'No In'}
                      {r.checkOutAt ? ` • Out ${formatTime(r.checkOutAt)}` : ''}
                      {r.workingMinutes > 0 ? ` • ${formatDuration(r.workingMinutes)}` : ''}
                    </p>
                    {r.extraHours > 0 && (
                      <p className="text-[11px] font-medium text-indigo-700">
                        OT: +{r.extraHours}h{r.extraRemark ? ` (${r.extraRemark})` : ''}
                      </p>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      r.status === 'Present'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : r.status === 'Half Day'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default WelderSelfPortalPage;
