import { useState, useEffect } from 'react';
import Modal from './common/Modal';
import api from '../services/api';
import toast from 'react-hot-toast';
import { UploadCloud, X, Film, Image as ImageIcon } from 'lucide-react';

const ProofMediaUploadModal = ({ order, isOpen, onClose, onSuccess }) => {
  const [files, setFiles] = useState([]); // Array<{ file, url, isVideo }>
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      files.forEach((f) => URL.revokeObjectURL(f.url));
      setFiles([]);
      setIsDragging(false);
    }
  }, [isOpen]);

  const addSelectedFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (incoming.length === 0) {
      toast.error('Please select image or video files only');
      return;
    }
    const mapped = incoming.map((file) => ({
      file,
      url: URL.createObjectURL(file),
      isVideo: file.type.startsWith('video/'),
    }));
    setFiles((prev) => [...prev, ...mapped].slice(0, 10));
  };

  const removeFileAt = (idx) => {
    setFiles((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!order || files.length === 0) {
      toast.error('Please add at least one proof image or video');
      return;
    }
    try {
      setUploading(true);
      const fd = new FormData();
      files.forEach((item) => fd.append('proofMedia', item.file));
      const res = await api.post(`/commerce/orders/${order._id}/proof-photo`, fd);
      toast.success('Proof media uploaded! Reflected to Raised Staff & Couriers.');
      if (onSuccess) await onSuccess(res.data?.order);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload proof media');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Upload Proof Images & Video — ${order?.invoiceNumber || order?.orderNumber || ''}`}
    >
      {order && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-0.5">
            <p className="font-bold text-slate-900">
              {order.customerName} {order.placeOfSupply || order.city ? `(${order.placeOfSupply || order.city})` : ''}
            </p>
            <p className="text-slate-600">
              {(order.items || []).map((i) => `${i.productName} x${i.qty}`).join(', ')}
            </p>
            {order.assignedStaffName && (
              <p className="text-slate-500">
                Raised / Follow-up Staff: <strong>{order.assignedStaffName}</strong>
              </p>
            )}
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
              addSelectedFiles(e.dataTransfer?.files);
            }}
            className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50 scale-[1.01]'
                : 'border-slate-300 bg-slate-50/70 hover:bg-slate-100/70'
            }`}
          >
            <UploadCloud className={`w-8 h-8 mb-2 ${isDragging ? 'text-emerald-600' : 'text-slate-500'}`} />
            <p className="text-xs font-bold text-slate-800 text-center">
              Drag &amp; Drop stove images or videos here, or <span className="text-emerald-700 underline">Browse Files</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Supports multiple Images (JPG, PNG) &amp; Videos (MP4, MOV) — up to 10 files
            </p>
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={(e) => {
                addSelectedFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          {files.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">
                Preview ({files.length} file{files.length > 1 ? 's' : ''} ready to upload):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {files.map((item, idx) => (
                  <div key={idx} className="relative rounded-xl border border-slate-200 bg-white overflow-hidden group">
                    {item.isVideo ? (
                      <video src={item.url} controls className="w-full h-28 object-cover bg-black" />
                    ) : (
                      <img src={item.url} alt={item.file.name} className="w-full h-28 object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => removeFileAt(idx)}
                      title="Remove"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                    <div className="px-2 py-1 text-[10px] text-slate-600 truncate flex items-center gap-1 bg-slate-50 border-t border-slate-100">
                      {item.isVideo ? <Film size={10} className="shrink-0 text-purple-600" /> : <ImageIcon size={10} className="shrink-0 text-emerald-600" />}
                      <span className="truncate">{item.file.name}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || files.length === 0}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {uploading ? 'Uploading...' : `Upload Proof (${files.length})`}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export default ProofMediaUploadModal;
