import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import jsQR from 'jsqr';
import {
  Camera,
  Cpu,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Settings,
  ArrowLeft,
  ShieldCheck,
  Clock,
  MapPin,
  UserCheck,
  Loader2,
  ScanLine
} from 'lucide-react';
import toast from 'react-hot-toast';
import API, { clearApiCache } from '../services/api';
import Esp32KioskModal from '../components/Esp32KioskModal';

const getTodayIst = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const KioskAttendancePage = () => {
  const [mode, setMode] = useState('webcam'); // 'webcam' | 'esp32'
  const [config, setConfig] = useState({
    esp32Ip: '10.41.152.139',
    localBridgeUrl: 'http://localhost:8000',
    locationTag: 'Main Office Reception'
  });
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  // Kiosk flow states: 'idle' | 'verifying' | 'countdown' | 'capturing' | 'success' | 'duplicate' | 'error'
  const [phase, setPhase] = useState('idle');
  const [countdown, setCountdown] = useState(3);
  const [statusMessage, setStatusMessage] = useState('Show Employee QR ID card to camera');
  const [verifiedEmployee, setVerifiedEmployee] = useState(null);
  const [resultRecord, setResultRecord] = useState(null);
  const [capturedPreview, setCapturedPreview] = useState(null);

  const [manualInput, setManualInput] = useState('');
  const [esp32Online, setEsp32Online] = useState(false);
  const [todayLogs, setTodayLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const phaseRef = useRef('idle');
  const resetTimerRef = useRef(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const loadConfigAndLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const [cfgRes, attRes] = await Promise.all([
        API.get('/attendance/kiosk/config', { headers: { 'x-skip-cache': 'true' } }),
        API.get(`/attendance/admin?date=${getTodayIst()}`, { headers: { 'x-skip-cache': 'true' } })
      ]);
      if (cfgRes.data?.config) {
        setConfig(cfgRes.data.config);
      }
      if (attRes.data?.records) {
        setTodayLogs(attRes.data.records);
      }
    } catch (err) {
      // silent
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    loadConfigAndLogs();
  }, [loadConfigAndLogs]);

  // Check Local ESP32 Bridge status when esp32 mode is active
  useEffect(() => {
    if (mode !== 'esp32') {
      setEsp32Online(false);
      return;
    }
    let active = true;
    const pingBridge = async () => {
      try {
        const res = await fetch(`${config.localBridgeUrl}/api/esp32/status`, { mode: 'cors' });
        if (active) setEsp32Online(res.ok);
      } catch {
        if (active) setEsp32Online(false);
      }
    };
    pingBridge();
    const interval = setInterval(pingBridge, 8000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [mode, config.localBridgeUrl]);

  // Webcam start/stop
  useEffect(() => {
    if (mode !== 'webcam') {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        toast.error('Camera permission needed for direct Kiosk mode.');
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [mode]);

  const scheduleReset = (delayMs = 3800) => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      setPhase('idle');
      setCountdown(3);
      setVerifiedEmployee(null);
      setResultRecord(null);
      setCapturedPreview(null);
      setStatusMessage('Show Employee QR ID card to camera');
    }, delayMs);
  };

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const captureCurrentWebcamBlob = () =>
    new Promise((resolve) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !video.videoWidth) {
        resolve(null);
        return;
      }
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const preview = canvas.toDataURL('image/jpeg', 0.88);
      setCapturedPreview(preview);
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.88);
    });

  // Step 2: Capture & submit selfie
  const performCheckIn = useCallback(
    async (emp) => {
      setPhase('capturing');
      setStatusMessage(`Capturing selfie for ${emp.name}...`);

      try {
        if (mode === 'esp32') {
          const bridgeForm = new FormData();
          bridgeForm.append('staff_id', emp.employeeId);
          const bridgeRes = await fetch(`${config.localBridgeUrl}/api/attendance/checkin`, {
            method: 'POST',
            body: bridgeForm
          });
          const bridgeData = await bridgeRes.json();
          if (!bridgeRes.ok) {
            throw new Error(bridgeData?.detail || bridgeData?.message || 'ESP32 capture failed');
          }

          // Sync verified check-in into cloud EMS MongoDB
          const syncRes = await API.post('/attendance/kiosk/checkin', {
            staff_id: emp.employeeId,
            date: bridgeData.date || getTodayIst(),
            check_in_time: bridgeData.check_in_time,
            location_tag: config.locationTag || 'Main Office Reception',
            image_hash: bridgeData.image_hash || '',
            drive_file_id: bridgeData.drive_file_id || null,
            drive_view_link: bridgeData.drive_view_link || '',
            drive_status: bridgeData.drive_status || 'uploaded',
            source: 'esp32_kiosk'
          });
          setResultRecord(syncRes.data);
          setPhase('success');
          setStatusMessage(`Present Marked for ${emp.name} (${emp.employeeId})`);
          clearApiCache('/attendance');
          loadConfigAndLogs();
          scheduleReset(3800);
          return;
        }

        // Webcam mode: capture JPEG blob -> POST multipart to /api/attendance/kiosk/checkin
        const blob = await captureCurrentWebcamBlob();
        if (!blob) {
          throw new Error('Camera frame unavailable. Allow webcam access and retry.');
        }

        const formData = new FormData();
        formData.append('photo', blob, `${emp.employeeId}_${getTodayIst()}.jpg`);
        formData.append('staff_id', emp.employeeId);
        formData.append('date', getTodayIst());
        formData.append('location_tag', config.locationTag || 'Main Office Reception');
        formData.append('source', 'webcam_kiosk');

        const res = await API.post('/attendance/kiosk/checkin', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        setResultRecord(res.data);
        setPhase('success');
        setStatusMessage(`Present Marked for ${emp.name} (${emp.employeeId})`);
        clearApiCache('/attendance');
        loadConfigAndLogs();
        scheduleReset(3800);
      } catch (err) {
        const msg = err.response?.data?.message || err.message || 'Check-in failed';
        if (err.response?.status === 409) {
          setPhase('duplicate');
          setStatusMessage(msg);
          scheduleReset(4000);
        } else {
          setPhase('error');
          setStatusMessage(msg);
          scheduleReset(3500);
        }
      }
    },
    [mode, config.localBridgeUrl, config.locationTag, loadConfigAndLogs]
  );

  // Step 1: Verify QR Guard -> Countdown -> Step 2
  const handleVerifyToken = useCallback(
    async (rawQrText) => {
      if (!rawQrText || phaseRef.current !== 'idle') return;
      setPhase('verifying');
      setStatusMessage('Verifying Staff QR & checking duplicate guard...');

      try {
        const res = await API.post('/attendance/kiosk/verify-qr', {
          qrToken: rawQrText,
          date: getTodayIst()
        });

        const data = res.data;
        if (data?.alreadyCheckedIn) {
          setVerifiedEmployee(data.employee);
          setResultRecord(data);
          setPhase('duplicate');
          setStatusMessage(`${data.employee?.name} is already checked in today`);
          scheduleReset(4200);
          return;
        }

        if (data?.employee) {
          setVerifiedEmployee(data.employee);
          setPhase('countdown');
          setCountdown(3);
          setStatusMessage(`Verified: ${data.employee.name} — Hold steady for selfie`);
        }
      } catch (err) {
        setPhase('error');
        setStatusMessage(err.response?.data?.message || 'Unrecognized QR / Employee ID');
        scheduleReset(3200);
      }
    },
    []
  );

  // Countdown tick during Step 2
  useEffect(() => {
    if (phase !== 'countdown' || !verifiedEmployee) return;
    if (countdown <= 0) {
      performCheckIn(verifiedEmployee);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, countdown, verifiedEmployee, performCheckIn]);

  // Continuous jsQR loop in Webcam mode when Idle
  useEffect(() => {
    if (mode !== 'webcam' || phase !== 'idle') return;

    const timer = setInterval(() => {
      if (phaseRef.current !== 'idle') return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState !== 4 || !video.videoWidth) return;

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qr = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert'
      });
      if (qr?.data) {
        handleVerifyToken(qr.data);
      }
    }, 350);

    return () => clearInterval(timer);
  }, [mode, phase, handleVerifyToken]);

  // Trigger ESP32 QR scan via local bridge
  const handleEsp32ScanClick = async () => {
    if (phase !== 'idle') return;
    setPhase('verifying');
    setStatusMessage('Capturing frame from ESP32-CAM & decoding QR...');
    try {
      const res = await fetch(`${config.localBridgeUrl}/api/esp32/scan-qr`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.detail || data?.message || 'No QR detected by ESP32-CAM');
      }
      const token = data.qr_token || data.staff_id;
      phaseRef.current = 'idle';
      setPhase('idle');
      await handleVerifyToken(token);
    } catch (err) {
      setPhase('error');
      setStatusMessage(err.message || 'Could not reach Local ESP32 Bridge');
      scheduleReset(3200);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    const val = manualInput.trim();
    setManualInput('');
    handleVerifyToken(val);
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Compact Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              to="/admin/attendance"
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Attendance
            </Link>
            <span className="text-slate-300">/</span>
            <span className="px-2 py-0.5 rounded bg-[#DC2C2B] text-white text-[10px] font-bold uppercase tracking-wider">
              Reception Kiosk
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              <MapPin className="w-3.5 h-3.5 text-[#DC2C2B]" />
              {config.locationTag || 'Main Office Reception'}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight">
            Smart QR & Selfie Attendance Kiosk
          </h1>
          <p className="text-xs text-slate-600 font-medium">
            2-Step Duplicate Guard (QR Verify → 3s Selfie Capture → Google Drive Deduplicated Sync)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setMode('webcam')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'webcam' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-[#DC2C2B]" />
              Webcam Kiosk
            </button>
            <button
              type="button"
              onClick={() => setMode('esp32')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mode === 'esp32' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 text-indigo-600" />
              ESP32-CAM Bridge
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsConfigOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            ESP32 & Bridge Settings
          </button>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Camera & Verification Stage */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
          {/* Status Header */}
          <div
            className={`px-4 py-3 border-b flex items-center justify-between text-xs font-bold ${
              phase === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : phase === 'duplicate' || phase === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : phase === 'countdown'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {phase === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : phase === 'duplicate' || phase === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-red-600" />
              ) : phase === 'verifying' || phase === 'capturing' ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#DC2C2B]" />
              ) : (
                <ScanLine className="w-4 h-4 text-[#DC2C2B]" />
              )}
              <span>{statusMessage}</span>
            </div>

            {mode === 'esp32' && (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                  esp32Online
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-slate-200 text-slate-700 border-slate-300'
                }`}
              >
                {esp32Online ? 'Bridge Online' : 'Bridge Offline'}
              </span>
            )}
          </div>

          {/* Camera Viewport */}
          <div className="relative bg-slate-950 aspect-[4/3] w-full flex items-center justify-center overflow-hidden">
            {mode === 'webcam' ? (
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : esp32Online ? (
              <img
                src={`${config.localBridgeUrl}/api/esp32/stream`}
                alt="ESP32-CAM Live Stream"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="p-6 text-center space-y-2 max-w-md">
                <Cpu className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-sm font-bold text-white">Local ESP32-CAM Bridge Not Connected</p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Ensure the Python Kiosk Bridge is running at{' '}
                  <code className="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-slate-200">
                    {config.localBridgeUrl}
                  </code>{' '}
                  on this PC, or switch to <strong>Webcam Kiosk</strong> for instant HTTPS check-ins.
                </p>
              </div>
            )}

            <canvas ref={canvasRef} className="hidden" />

            {/* QR Scan Frame Overlay when Idle */}
            {phase === 'idle' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-52 h-52 border-2 border-white/70 rounded-2xl shadow-[0_0_0_9999px_rgba(2,6,23,0.28)] flex items-end justify-center pb-2">
                  <span className="px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-bold">
                    Align QR ID Card
                  </span>
                </div>
              </div>
            )}

            {/* Step 2 Countdown Overlay */}
            {phase === 'countdown' && verifiedEmployee && (
              <div className="absolute inset-0 bg-slate-950/55 flex flex-col items-center justify-center text-white p-4 text-center">
                <div className="text-6xl font-black tracking-tight text-white drop-shadow-md">
                  {countdown}
                </div>
                <div className="mt-3 text-base font-bold">{verifiedEmployee.name}</div>
                <div className="text-xs text-slate-200">
                  {verifiedEmployee.employeeId} • {verifiedEmployee.department}
                </div>
                <div className="mt-2 px-3 py-1 rounded-md bg-[#DC2C2B] text-xs font-bold">
                  Look at camera for attendance selfie
                </div>
              </div>
            )}

            {/* Success Overlay */}
            {phase === 'success' && verifiedEmployee && (
              <div className="absolute inset-0 bg-emerald-950/90 flex flex-col items-center justify-center text-white p-5 text-center">
                {capturedPreview && (
                  <img
                    src={capturedPreview}
                    alt={verifiedEmployee.name}
                    className="w-28 h-28 rounded-xl object-cover border-2 border-emerald-400 shadow-lg mb-3"
                  />
                )}
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mb-1" />
                <div className="text-lg font-extrabold">{verifiedEmployee.name}</div>
                <div className="text-xs text-emerald-200">
                  {verifiedEmployee.employeeId} • Present Marked ({resultRecord?.driveStatus || 'uploaded'})
                </div>
              </div>
            )}

            {/* Duplicate Guard Overlay */}
            {phase === 'duplicate' && verifiedEmployee && (
              <div className="absolute inset-0 bg-red-950/92 flex flex-col items-center justify-center text-white p-5 text-center">
                <AlertTriangle className="w-10 h-10 text-amber-300 mb-2" />
                <div className="text-lg font-extrabold">Already Checked In Today</div>
                <div className="text-xs text-red-200 mt-1">
                  {verifiedEmployee.name} ({verifiedEmployee.employeeId}) already has a check-in recorded for {getTodayIst()}.
                </div>
              </div>
            )}
          </div>

          {/* Controls & Manual Fallback */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {mode === 'esp32' && (
              <button
                type="button"
                onClick={handleEsp32ScanClick}
                disabled={phase !== 'idle' || !esp32Online}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#DC2C2B] hover:bg-red-700 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                Scan QR via ESP32
              </button>
            )}

            <form onSubmit={handleManualSubmit} className="flex-1 flex items-center gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Or enter / scan Employee ID (e.g. TSMG007 or verify URL)..."
                className="flex-1 px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#DC2C2B]"
              />
              <button
                type="submit"
                disabled={!manualInput.trim() || phase !== 'idle'}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                Verify & Punch
              </button>
            </form>
          </div>
        </div>

        {/* Right: Today's Live Check-In Feed & Duplicate Guards Info */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#DC2C2B]" />
                <h2 className="text-sm font-bold text-slate-900">Today&apos;s Check-Ins ({todayLogs.length})</h2>
              </div>
              <button
                type="button"
                onClick={loadConfigAndLogs}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                title="Refresh feed"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {todayLogs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No attendance punches recorded yet today ({getTodayIst()}).
                </div>
              ) : (
                todayLogs.map((rec) => {
                  const empName = rec.employee?.name || rec.employeeId;
                  const timeLabel = rec.checkIn
                    ? new Date(rec.checkIn).toLocaleTimeString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                      })
                    : '—';
                  return (
                    <div key={rec._id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {empName}{' '}
                          <span className="font-mono text-[11px] font-semibold text-slate-500">
                            ({rec.employeeId})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {timeLabel}
                          </span>
                          <span>•</span>
                          <span className="truncate">
                            {rec.kioskLocationTag || rec.location?.address || rec.department}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                          rec.source === 'esp32_kiosk' || rec.source === 'webcam_kiosk'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {rec.source === 'esp32_kiosk'
                          ? 'ESP32'
                          : rec.source === 'webcam_kiosk'
                          ? 'Kiosk'
                          : rec.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-2 border border-slate-800">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              Active Duplicate & Cloud Protections
            </div>
            <ul className="text-xs text-slate-200 space-y-1.5 leading-relaxed">
              <li>1. Pre-Capture QR Guard blocks double punch before camera countdown.</li>
              <li>2. Unique index <code className="font-mono text-slate-300">(employeeId, date)</code> prevents race conditions.</li>
              <li>3. SHA-256 selfie byte-hash blocks identical frame re-submissions.</li>
              <li>4. Google Drive filename check reuses existing <code className="font-mono text-slate-300">&lt;ID&gt;_&lt;DATE&gt;.jpg</code>.</li>
            </ul>
          </div>
        </div>
      </div>

      <Esp32KioskModal
        isOpen={isConfigOpen}
        onClose={() => {
          setIsConfigOpen(false);
          loadConfigAndLogs();
        }}
      />
    </div>
  );
};

export default KioskAttendancePage;
