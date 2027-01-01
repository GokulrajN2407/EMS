import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import API from '../services/api';
import { ShieldCheck, Calendar, MapPin, User, Tag, Hash, AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatStickerDate } from '../components/AssetStickerCard';
import { resolveAssetBranding } from '../utils/assetBrands';

export default function PublicAssetView() {
  const { assetId } = useParams();
  const [asset, setAsset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    API.get(`/assets/public/${encodeURIComponent(assetId || '')}`)
      .then((res) => {
        if (active) setAsset(res.data?.data || null);
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || 'Asset not found or removed.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [assetId]);

  return (
    <div className="min-h-screen bg-[#F4F3EF] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-white border-b border-slate-200 px-6 py-5 flex flex-col items-center text-center">
          <img
            src={resolveAssetBranding(asset).companyLogo}
            alt={resolveAssetBranding(asset).companyName}
            className="h-12 object-contain mb-2"
          />
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            Verified Office Property
          </div>
        </div>

        <div className="p-6">
          {loading ? (
            <p className="text-center text-sm text-slate-500 py-8">Checking asset record...</p>
          ) : error ? (
            <div className="text-center py-6 space-y-2">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <p className="text-base font-bold text-slate-900">Asset Not Found</p>
              <p className="text-sm text-slate-600">{error}</p>
            </div>
          ) : asset ? (
            <div className="space-y-4">
              <div className="text-center pb-3 border-b border-slate-100">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Asset ID</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-0.5">{asset.assetId}</div>
                <div className="text-lg font-bold text-[#DC2C2B] mt-1">{asset.name}</div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <span className="text-xs text-slate-500 flex items-center gap-1"><Tag className="w-3 h-3" /> Category</span>
                  <strong className="text-slate-900 block mt-0.5">{asset.category || '—'}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <span className="text-xs text-slate-500 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Status</span>
                  <strong className="text-slate-900 block mt-0.5">{asset.status || 'Active'}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <span className="text-xs text-slate-500 flex items-center gap-1"><Calendar className="w-3 h-3" /> Date</span>
                  <strong className="text-slate-900 block mt-0.5">{formatStickerDate(asset.purchaseDate)}</strong>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <span className="text-xs text-slate-500 flex items-center gap-1"><MapPin className="w-3 h-3" /> Location</span>
                  <strong className="text-slate-900 block mt-0.5">{asset.location || '—'}</strong>
                </div>
                {asset.assignedTo && (
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 col-span-2">
                    <span className="text-xs text-slate-500 flex items-center gap-1"><User className="w-3 h-3" /> Assigned To</span>
                    <strong className="text-slate-900 block mt-0.5">
                      {asset.assignedTo} {asset.department ? `(${asset.department})` : ''}
                    </strong>
                  </div>
                )}
                {(asset.brand || asset.model || asset.serialNumber) && (
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 col-span-2">
                    <span className="text-xs text-slate-500 flex items-center gap-1"><Hash className="w-3 h-3" /> Hardware Details</span>
                    <strong className="text-slate-900 block mt-0.5">
                      {[asset.brand, asset.model].filter(Boolean).join(' ') || '—'}
                      {asset.serialNumber ? ` · S/N: ${asset.serialNumber}` : ''}
                    </strong>
                  </div>
                )}
              </div>

              <p className="text-center text-xs font-semibold text-slate-500 pt-2 border-t border-slate-100">
                {resolveAssetBranding(asset).footerText} · Do not remove sticker
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <Link to="/" className="text-xs text-slate-500 hover:underline mt-4">
        ems.thesmgroups.com
      </Link>
    </div>
  );
}
