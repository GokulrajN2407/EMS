import Modal from './common/Modal';
import { Film, Image as ImageIcon, ExternalLink } from 'lucide-react';

const resolveUrl = (path, base) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return path;
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
};

const ProofMediaViewerModal = ({ order, isOpen, onClose, backendBase = 'https://api.thesmgroups.com' }) => {
  if (!order) return null;

  const mediaList = (
    order.proofMedia && order.proofMedia.length > 0
      ? order.proofMedia
      : (order.proofStockPhoto ? [order.proofStockPhoto] : [])
  )
    .filter(Boolean)
    .map((m) => resolveUrl(m, backendBase));

  const labelUrl = order.shippingLabelUrl ? resolveUrl(order.shippingLabelUrl, backendBase) : '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="sm:max-w-3xl"
      title={`Proof Media — ${order.invoiceNumber || order.orderNumber || ''} (${order.customerName || ''})`}
    >
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between flex-wrap gap-2">
          <div>
            <p className="font-bold text-slate-900">
              {(order.items || []).map((i) => `${i.productName} × ${i.qty}`).join(', ')}
            </p>
            {order.proofUploadedBy && (
              <p className="text-slate-500 mt-0.5">Uploaded by: <strong>{order.proofUploadedBy}</strong></p>
            )}
          </div>
          <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-900 font-bold text-[11px]">
            {mediaList.length} File{mediaList.length !== 1 ? 's' : ''}
          </span>
        </div>

        {mediaList.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">No proof images or videos uploaded yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
            {mediaList.map((src, idx) => {
              const isVideo = /\.(mp4|mov|webm|ogg|m4v)$/i.test(src);
              return (
                <div key={idx} className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
                  {isVideo ? (
                    <video src={src} controls className="w-full h-56 object-contain bg-black" />
                  ) : (
                    <img src={src} alt={`Proof ${idx + 1}`} className="w-full h-56 object-contain bg-slate-100" />
                  )}
                  <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700 inline-flex items-center gap-1">
                      {isVideo ? <Film size={12} className="text-purple-600" /> : <ImageIcon size={12} className="text-emerald-600" />}
                      {isVideo ? `Video ${idx + 1}` : `Photo ${idx + 1}`}
                    </span>
                    <a href={src} target="_blank" rel="noreferrer" className="text-blue-700 font-semibold hover:underline inline-flex items-center gap-1">
                      <span>Open</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {labelUrl && (
          <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between text-xs">
            <span className="font-bold text-purple-900">Courier Shipping Label Attached</span>
            <a href={labelUrl} target="_blank" rel="noreferrer" className="px-3 py-1 rounded-lg bg-purple-700 text-white font-bold inline-flex items-center gap-1">
              <span>View Label</span>
              <ExternalLink size={12} />
            </a>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default ProofMediaViewerModal;
