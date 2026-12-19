import React, { useState, useEffect, useContext, useRef } from 'react';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { 
  FileCheck2, 
  UploadCloud, 
  FileText, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Download, 
  ExternalLink, 
  RefreshCw, 
  Trash2, 
  ShieldCheck, 
  HelpCircle,
  Eye,
  X,
  FileCheck
} from 'lucide-react';

const EmployeeNpcDocumentPage = () => {
  const { user } = useContext(AuthContext);

  const [document, setDocument] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [certificateNumber, setCertificateNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [showReplaceForm, setShowReplaceForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef(null);

  const fetchMyDocument = async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await API.get('/npc-documents/my');
      if (res.data?.document) {
        setDocument(res.data.document);
        setCertificateNumber(res.data.document.certificateNumber || '');
        setNotes(res.data.document.notes || '');
      } else {
        setDocument(null);
      }
    } catch (err) {
      console.error('Failed to fetch NPC document:', err);
      setErrorMsg('Could not load existing document details. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyDocument();
  }, []);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleFileSelection = (file) => {
    const validExtensions = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'heic'];
    const ext = file.name.split('.').pop().toLowerCase();
    
    if (!validExtensions.includes(ext)) {
      setErrorMsg('Invalid file format. Please upload a PDF or image file (PNG, JPG, WEBP).');
      setSelectedFile(null);
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg('File size exceeds 25 MB. Please compress the file and try again.');
      setSelectedFile(null);
      return;
    }

    setErrorMsg('');
    setSelectedFile(file);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please select a file to upload.');
      return;
    }

    try {
      setUploading(true);
      setErrorMsg('');

      const formData = new FormData();
      formData.append('document', selectedFile);
      formData.append('certificateNumber', certificateNumber.trim());
      formData.append('notes', notes.trim());

      const res = await API.post('/npc-documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success) {
        setSuccessMsg('NPC Document successfully uploaded and submitted for review!');
        setDocument(res.data.document);
        setSelectedFile(null);
        setShowReplaceForm(false);
        setTimeout(() => setSuccessMsg(''), 4000);
      }
    } catch (err) {
      console.error('Upload error:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to upload document. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    try {
      return new Date(dateStr).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return dateStr;
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <LogoSpinner size="lg" text="Loading NPC Certificate Details..." />
      </div>
    );
  }

  const isApproved = document?.status === 'Approved';
  const isPending = document?.status === 'Pending Review';
  const isRejected = document?.status === 'Rejected';
  const hasDocument = Boolean(document);

  const fileUrl = document?.fileUrl ? `${document.fileUrl}?token=${localStorage.getItem('token') || ''}` : '';
  const isPdf = document?.fileName?.toLowerCase().endsWith('.pdf') || document?.fileType === 'application/pdf';

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in pb-12">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#DC2C2B]/10 text-[#DC2C2B] flex items-center justify-center shadow-2xs">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Non Pending Certificate (NPC)
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 font-medium">
            Upload and maintain your official Non Pending Certificate for company compliance and audit records.
          </p>
        </div>

        {hasDocument && !showReplaceForm && (
          <button
            onClick={() => setShowReplaceForm(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold rounded-xl border border-slate-300 shadow-2xs transition-all active:scale-95 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Replace / Re-upload Document</span>
          </button>
        )}
      </div>

      {/* Toast Notifications */}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-2xl flex items-center gap-2.5 text-xs font-bold shadow-2xs animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 px-4 py-3 rounded-2xl flex items-center gap-2.5 text-xs font-bold shadow-2xs animate-fade-in">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Status Hero Card */}
      <div className={`p-5 sm:p-6 rounded-3xl border shadow-xs transition-all ${
        isApproved 
          ? 'bg-gradient-to-br from-emerald-500/10 via-emerald-50/50 to-white border-emerald-300'
          : isPending
          ? 'bg-gradient-to-br from-amber-500/10 via-amber-50/50 to-white border-amber-300'
          : isRejected
          ? 'bg-gradient-to-br from-rose-500/10 via-rose-50/50 to-white border-rose-300'
          : 'bg-gradient-to-br from-slate-100 via-white to-slate-50 border-slate-200'
      }`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
              isApproved 
                ? 'bg-emerald-500 text-white' 
                : isPending 
                ? 'bg-amber-500 text-white'
                : isRejected
                ? 'bg-rose-500 text-white'
                : 'bg-slate-300 text-slate-700'
            }`}>
              {isApproved && <ShieldCheck className="w-6 h-6 stroke-[2.2]" />}
              {isPending && <Clock className="w-6 h-6 stroke-[2.2] animate-pulse" />}
              {isRejected && <AlertTriangle className="w-6 h-6 stroke-[2.2]" />}
              {!hasDocument && <FileText className="w-6 h-6 stroke-[2.2]" />}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900">
                  {isApproved && 'Certificate Verified & Approved'}
                  {isPending && 'Document Uploaded • Under Admin Review'}
                  {isRejected && 'Re-upload Required (Rejected by Admin)'}
                  {!hasDocument && 'No Certificate Uploaded Yet'}
                </h2>
                <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border shadow-2xs ${
                  isApproved 
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : isPending
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : isRejected
                    ? 'bg-rose-50 text-rose-900 border-rose-300'
                    : 'bg-slate-100 text-slate-700 border-slate-300'
                }`}>
                  {document?.status || 'Missing'}
                </span>
              </div>

              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {isApproved && 'Your official Non Pending Certificate has been reviewed and approved by management. No further action needed.'}
                {isPending && 'Your document has been safely submitted. Admin will verify it shortly. You will be notified once reviewed.'}
                {isRejected && (document?.adminRemarks ? `Admin Remarks: "${document.adminRemarks}". Please review and upload a corrected document.` : 'Your submission was not accepted. Please upload a clear and valid certificate.')}
                {!hasDocument && 'All team members are required to submit an active Non Pending Certificate (NPC) document. Please use the form below to upload.'}
              </p>
            </div>
          </div>

          {hasDocument && (
            <div className="shrink-0 flex items-center gap-2 text-xs text-slate-500 font-mono bg-white/80 p-2.5 rounded-xl border border-slate-200">
              <span className="font-semibold text-slate-700">Uploaded:</span>
              <span>{formatDate(document.uploadedAt)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Upload / Replace Form */}
      {(!hasDocument || showReplaceForm) && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <UploadCloud className="w-5 h-5 text-[#DC2C2B]" />
              <h3 className="font-extrabold text-slate-900 text-base">
                {hasDocument ? 'Replace Non Pending Certificate' : 'Upload Non Pending Certificate'}
              </h3>
            </div>
            {hasDocument && (
              <button
                type="button"
                onClick={() => {
                  setShowReplaceForm(false);
                  setSelectedFile(null);
                }}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>

          <form onSubmit={handleUploadSubmit} className="space-y-4">
            
            {/* Drag & Drop File Zone */}
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`p-8 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                dragActive 
                  ? 'border-[#DC2C2B] bg-[#DC2C2B]/5 scale-[0.99]' 
                  : selectedFile
                  ? 'border-emerald-400 bg-emerald-50/30'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50/60 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/png,image/jpeg,image/jpg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              {selectedFile ? (
                <div className="space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-md">
                    <FileCheck className="w-6 h-6" />
                  </div>
                  <div className="font-extrabold text-slate-900 text-sm">
                    {selectedFile.name}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {formatFileSize(selectedFile.size)} • {selectedFile.type || 'Document'}
                  </div>
                  <span className="inline-block text-[11px] font-bold text-emerald-700 bg-emerald-100/70 px-3 py-1 rounded-full">
                    Ready to upload • Click to change file
                  </span>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-slate-200/80 text-slate-700 flex items-center justify-center mx-auto">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <p className="font-bold text-slate-800 text-sm">
                    Click to browse or drag and drop your certificate here
                  </p>
                  <p className="text-xs text-slate-500">
                    Supports high-resolution PDF or Image files (PNG, JPG, WEBP) up to 25 MB
                  </p>
                </div>
              )}
            </div>

            {/* Optional Metadata Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Certificate / Document Number (Optional)
                </label>
                <input
                  type="text"
                  value={certificateNumber}
                  onChange={(e) => setCertificateNumber(e.target.value)}
                  placeholder="e.g. NPC-2026-0042"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#DC2C2B] focus:ring-1 focus:ring-[#DC2C2B] text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1">
                  Notes / Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Issued by certified testing laboratory"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-[#DC2C2B] focus:ring-1 focus:ring-[#DC2C2B] text-xs"
                />
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={uploading || !selectedFile}
                className="px-6 py-2.5 bg-[#DC2C2B] hover:bg-[#B91C1C] disabled:bg-slate-300 text-white font-extrabold text-xs rounded-xl shadow-md transition-all active:scale-95 inline-flex items-center gap-2 cursor-pointer"
              >
                {uploading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Uploading Certificate...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>{hasDocument ? 'Submit Replacement' : 'Upload & Submit Document'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Live Document Viewer & Actions (If Document is present) */}
      {hasDocument && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          
          {/* Card Top Strip */}
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-[#DC2C2B] flex items-center justify-center shrink-0 shadow-2xs">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                  <span>{document.originalFilename}</span>
                  {document.certificateNumber && (
                    <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700">
                      #{document.certificateNumber}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 font-mono mt-0.5">
                  {formatFileSize(document.fileSize)} • Uploaded {formatDate(document.uploadedAt)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <a
                href={fileUrl}
                download={document.originalFilename}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>

              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-2xs"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Full Window</span>
              </a>
            </div>
          </div>

          {/* Inline Document Preview Box */}
          <div className="p-4 sm:p-6 bg-slate-100/60 min-h-[420px] flex items-center justify-center">
            {isPdf ? (
              <div className="w-full bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <iframe
                  src={fileUrl}
                  title="NPC Document PDF Preview"
                  className="w-full h-[580px] border-0"
                />
              </div>
            ) : (
              <div className="max-w-2xl max-h-[580px] bg-white p-2 rounded-2xl shadow-md border border-slate-200 overflow-hidden">
                <img
                  src={fileUrl}
                  alt={document.originalFilename}
                  className="max-h-[550px] w-auto mx-auto object-contain rounded-xl"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Guidelines & Compliance FAQ */}
      <div className="bg-slate-50 border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-3 text-xs text-slate-600">
        <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
          <HelpCircle className="w-4 h-4 text-[#DC2C2B]" />
          <span>NPC (Non Pending Certificate) Instructions & Corporate Policy</span>
        </div>
        <ul className="space-y-1.5 list-disc pl-5 leading-relaxed font-medium">
          <li><strong>Document Requirement:</strong> All company staff and technical personnel must submit a valid Non Pending Certificate for clearance and compliance verification.</li>
          <li><strong>Legibility:</strong> Please ensure all seals, signatures, and batch reference numbers on the certificate are sharp, clear, and unblurred.</li>
          <li><strong>Verification Timeframe:</strong> Once uploaded, HR/Admin will review the document within 24 to 48 business hours. You can track verification status directly on this page.</li>
        </ul>
      </div>

    </div>
  );
};

export default EmployeeNpcDocumentPage;
