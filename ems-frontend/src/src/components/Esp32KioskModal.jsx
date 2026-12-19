import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Copy,
  Check,
  RefreshCw,
  Cpu,
  KeyRound,
  Save,
  MonitorPlay,
  Code2,
  FolderCheck,
  Loader2,
  ShieldCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import API from '../services/api';

const APPS_SCRIPT_CODE = `// Google Apps Script — Duplicate-Free Attendance Uploader
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var folderId = payload.folder_id;
    var filename = payload.filename; // <staff_id>_<YYYY-MM-DD>.jpg
    var mimeType = payload.mime_type || 'image/jpeg';
    var base64Data = payload.image_base64;

    var folder = DriveApp.getFolderById(folderId);
    var existing = folder.getFilesByName(filename);

    // Duplicate Guard: reuse existing file if already uploaded today
    if (existing.hasNext()) {
      var file = existing.next();
      return ContentService.createTextOutput(JSON.stringify({
        status: 'deduplicated',
        file_id: file.getId(),
        view_link: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1024'
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var bytes = Utilities.base64Decode(base64Data);
    var blob = Utilities.newBlob(bytes, mimeType, filename);
    var created = folder.createFile(blob);
    created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return ContentService.createTextOutput(JSON.stringify({
      status: 'uploaded',
      file_id: created.getId(),
      view_link: 'https://drive.google.com/thumbnail?id=' + created.getId() + '&sz=w1024'
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}`;

const Esp32KioskModal = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('settings');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const [config, setConfig] = useState({
    esp32Ip: '10.41.152.139',
    localBridgeUrl: 'http://localhost:8000',
    locationTag: 'Main Office Reception',
    googleDriveMode: 'ems_native_drive',
    appsScriptUrl: '',
    driveFolderId: '',
    kioskApiKey: ''
  });

  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    const fetchConfig = async () => {
      setLoading(true);
      try {
        const res = await API.get('/attendance/kiosk/config', { headers: { 'x-skip-cache': 'true' } });
        if (mounted && res.data?.config) {
          setConfig(res.data.config);
        }
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load ESP32 Kiosk settings');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchConfig();
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  const handleSave = async (regenerateKey = false) => {
    setSaving(true);
    try {
      const res = await API.put('/attendance/kiosk/config', {
        ...config,
        regenerateKey
      });
      if (res.data?.config) {
        setConfig(res.data.config);
      }
      toast.success(regenerateKey ? 'New Kiosk API Key generated' : 'ESP32 Kiosk settings saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error('Clipboard permission denied');
    }
  };

  const apiOrigin =
    typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? `${window.location.origin}/api`
      : 'https://ems.thesmgroups.com/api';

  const pythonBridgeSnippet = `# Inside app/main.py -> attendance_checkin()
import httpx

async def sync_to_ems(staff_id, date_str, check_in_time, location_tag, image_hash, drive_file_id, drive_view_link, drive_status, image_base64=None):
    headers = {"x-kiosk-key": "${config.kioskApiKey || '<YOUR_KIOSK_API_KEY>'}"}
    payload = {
        "staff_id": staff_id,
        "date": date_str,
        "check_in_time": check_in_time,
        "location_tag": location_tag,
        "image_hash": image_hash,
        "drive_file_id": drive_file_id,
        "drive_view_link": drive_view_link,
        "drive_status": drive_status,
        "source": "esp32_kiosk",
        # Optional: pass image_base64 if EMS should handle Drive upload
        # "image_base64": image_base64,
    }
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.post("${apiOrigin}/attendance/sync", json=payload, headers=headers)
        return r.json()`;

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#DC2C2B] flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">ESP32-CAM & Smart Kiosk Integration</h3>
              <p className="text-xs text-slate-300">
                QR Pre-Capture Guard • SHA-256 Deduplication • Google Drive Auto-Sync
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {[
              { id: 'settings', label: 'Hardware & Settings', icon: Cpu },
              { id: 'bridge', label: 'Python Bridge & API', icon: Code2 },
              { id: 'appsscript', label: 'Google Apps Script', icon: FolderCheck }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#DC2C2B] text-[#DC2C2B] bg-white rounded-t-lg'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/admin/kiosk');
            }}
            className="mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DC2C2B] hover:bg-red-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <MonitorPlay className="w-3.5 h-3.5" />
            Launch Reception Kiosk
          </button>
        </div>

        {/* Body */}
        <div className="p-5 max-h-[70vh] overflow-y-auto space-y-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-600 text-xs font-semibold">
              <Loader2 className="w-5 h-5 animate-spin text-[#DC2C2B]" />
              Loading Kiosk configuration...
            </div>
          ) : activeTab === 'settings' ? (
            <div className="space-y-4">
              {/* Duplicate Prevention Status Strip */}
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
                <ShieldCheck className="w-4.5 h-4.5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-900 leading-relaxed">
                  <strong>4-Layer Duplicate Protection Active:</strong> (1) Pre-capture QR check blocks already-punched staff,
                  (2) MongoDB unique index <code className="px-1 py-0.5 bg-white rounded border border-emerald-200 font-mono text-[11px]">(employeeId, date)</code>,
                  (3) Same-day SHA-256 selfie byte-hash guard, and (4) Google Drive filename check before upload.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    ESP32-CAM LAN IP Address
                  </label>
                  <input
                    type="text"
                    value={config.esp32Ip}
                    onChange={(e) => setConfig({ ...config, esp32Ip: e.target.value })}
                    placeholder="10.41.152.139"
                    className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#DC2C2B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Local Python Kiosk Proxy URL
                  </label>
                  <input
                    type="text"
                    value={config.localBridgeUrl}
                    onChange={(e) => setConfig({ ...config, localBridgeUrl: e.target.value })}
                    placeholder="http://localhost:8000"
                    className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#DC2C2B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Office Location Tag
                  </label>
                  <input
                    type="text"
                    value={config.locationTag}
                    onChange={(e) => setConfig({ ...config, locationTag: e.target.value })}
                    placeholder="Main Office Reception"
                    className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#DC2C2B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Google Drive Upload Mode
                  </label>
                  <select
                    value={config.googleDriveMode}
                    onChange={(e) => setConfig({ ...config, googleDriveMode: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#DC2C2B]"
                  >
                    <option value="ems_native_drive">EMS Native Google Drive (Auto-Deduplicated)</option>
                    <option value="apps_script_webhook">Google Apps Script Webhook</option>
                  </select>
                </div>
              </div>

              {config.googleDriveMode === 'apps_script_webhook' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Apps Script Web App URL
                    </label>
                    <input
                      type="text"
                      value={config.appsScriptUrl}
                      onChange={(e) => setConfig({ ...config, appsScriptUrl: e.target.value })}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#DC2C2B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Drive Folder ID
                    </label>
                    <input
                      type="text"
                      value={config.driveFolderId}
                      onChange={(e) => setConfig({ ...config, driveFolderId: e.target.value })}
                      placeholder="1AbCdEf..."
                      className="w-full px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#DC2C2B]"
                    />
                  </div>
                </div>
              )}

              {/* Kiosk API Key */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <KeyRound className="w-4 h-4 text-[#DC2C2B]" />
                    <span>Kiosk Sync Secret Key (<code className="font-mono text-[11px]">x-kiosk-key</code>)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    disabled={saving}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-[#DC2C2B] cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Regenerate Key
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={config.kioskApiKey || ''}
                    className="flex-1 px-3 py-2 text-xs font-mono font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(config.kioskApiKey, 'kioskKey')}
                    className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'kioskKey' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'kioskKey' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>
          ) : activeTab === 'bridge' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-bold text-slate-700 uppercase text-[10px]">Step 1: Verify QR Guard</div>
                  <code className="block mt-1 font-mono text-[11px] text-slate-900 break-all">
                    POST {apiOrigin}/attendance/kiosk/verify-qr
                  </code>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-bold text-slate-700 uppercase text-[10px]">Step 2: Kiosk Check-In / Sync</div>
                  <code className="block mt-1 font-mono text-[11px] text-slate-900 break-all">
                    POST {apiOrigin}/attendance/sync
                  </code>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between text-xs font-bold">
                  <span>Python FastAPI Kiosk Bridge Sync Helper</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(pythonBridgeSnippet, 'pySnippet')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] cursor-pointer"
                  >
                    {copiedId === 'pySnippet' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'pySnippet' ? 'Copied' : 'Copy Code'}
                  </button>
                </div>
                <pre className="p-3 bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {pythonBridgeSnippet}
                </pre>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-700">
                Optional webhook mode: deploy this script at{' '}
                <span className="font-semibold text-slate-900">script.google.com</span> as a Web App (Execute as Me, Anyone has access) to ensure duplicate-free <code className="font-mono bg-slate-100 px-1 rounded">&lt;staff_id&gt;_&lt;YYYY-MM-DD&gt;.jpg</code> uploads.
              </p>
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between text-xs font-bold">
                  <span>google_apps_script.gs</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(APPS_SCRIPT_CODE, 'gasCode')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] cursor-pointer"
                  >
                    {copiedId === 'gasCode' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'gasCode' ? 'Copied' : 'Copy Script'}
                  </button>
                </div>
                <pre className="p-3 bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed max-h-80">
                  {APPS_SCRIPT_CODE}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
          >
            Close
          </button>

          {activeTab === 'settings' && (
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2C2B] hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Settings
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default Esp32KioskModal;
