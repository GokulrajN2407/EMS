import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export const formatStickerDate = (val) => {
  if (!val) {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};

export const getAssetQrUrl = (assetId = 'TSMG-AS-001') => {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ems.thesmgroups.com';
  return `${origin}/asset/${encodeURIComponent(String(assetId || 'TSMG-AS-001').trim().toUpperCase())}`;
};

const drawRoundedRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

const drawLeftCapRoundedRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/**
 * Pure Canvas 1600×800 (300-DPI print quality) sticker generator
 * Matches the exact uploaded THE SM GROUPS® Asset Sticker design!
 */
export async function renderAssetStickerDataUrl(asset) {
  const W = 1600;
  const H = 800;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Clear white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Outer thick rounded black frame
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 48);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  // Top SM Groups HD logo (centered)
  try {
    const logo = await loadImage('/sm-groups-hd-logo.png');
    const maxW = 760;
    const maxH = 165;
    const scale = Math.min(maxW / logo.width, maxH / logo.height);
    const lw = logo.width * scale;
    const lh = logo.height * scale;
    ctx.drawImage(logo, (W - lw) / 2, 42 + (maxH - lh) / 2, lw, lh);
  } catch {
    ctx.fillStyle = '#DC2C2B';
    ctx.font = 'bold 72px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('THE SM GROUPS®', W / 2, 125);
  }

  // Top divider rule
  ctx.fillStyle = '#000000';
  ctx.fillRect(72, 224, W - 144, 6);

  // Left 3 Pill Rows
  const assetId = String(asset?.assetId || 'TSMG-AS-001').toUpperCase();
  const assetName = String(asset?.name || 'Asset').trim() || 'Asset';
  const dateStr = formatStickerDate(asset?.purchaseDate);

  const rows = [
    { label: 'Asset ID', value: assetId },
    { label: 'Asset Name', value: assetName },
    { label: 'Date', value: dateStr }
  ];

  const pillX = 72;
  const pillW = 1045;
  const pillH = 98;
  const pillGap = 24;
  const startY = 278;
  const labelW = 342;

  rows.forEach((row, idx) => {
    const py = startY + idx * (pillH + pillGap);

    // Outer rounded pill
    drawRoundedRect(ctx, pillX, py, pillW, pillH, 20);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    // Solid black left label cap
    drawLeftCapRoundedRect(ctx, pillX, py, labelW, pillH, 20);
    ctx.fillStyle = '#000000';
    ctx.fill();

    // Label text (white bold)
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.label, pillX + 34, py + pillH / 2 + 2);

    // Colon separator
    ctx.fillStyle = '#000000';
    ctx.font = '800 50px "Segoe UI", Arial, sans-serif';
    ctx.fillText(':', pillX + labelW + 30, py + pillH / 2);

    // Value text (auto-shrink if long!)
    let fontSize = 50;
    const maxValW = pillW - labelW - 108;
    ctx.font = `800 ${fontSize}px "Segoe UI", Arial, sans-serif`;
    while (ctx.measureText(row.value).width > maxValW && fontSize > 26) {
      fontSize -= 2;
      ctx.font = `800 ${fontSize}px "Segoe UI", Arial, sans-serif`;
    }
    ctx.fillText(row.value, pillX + labelW + 76, py + pillH / 2 + 2, maxValW);
  });

  // Right QR Code + 4 Corner Viewfinder Brackets
  const qrBoxSize = 310;
  const qrCenterX = 1345;
  const qrCenterY = 448;
  const qrX = qrCenterX - qrBoxSize / 2;
  const qrY = qrCenterY - qrBoxSize / 2;

  const qrDataUrl = await QRCode.toDataURL(getAssetQrUrl(assetId), {
    width: 600,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' }
  });
  const qrImg = await loadImage(qrDataUrl);
  ctx.drawImage(qrImg, qrX + 12, qrY + 12, qrBoxSize - 24, qrBoxSize - 24);

  // 4 rounded black corner brackets
  const bLen = 58;
  const bRad = 32;
  const bx1 = qrX - 18;
  const by1 = qrY - 18;
  const bx2 = qrX + qrBoxSize + 18;
  const by2 = qrY + qrBoxSize + 18;

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Top-left
  ctx.beginPath();
  ctx.moveTo(bx1, by1 + bLen);
  ctx.lineTo(bx1, by1 + bRad);
  ctx.quadraticCurveTo(bx1, by1, bx1 + bRad, by1);
  ctx.lineTo(bx1 + bLen, by1);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(bx2 - bLen, by1);
  ctx.lineTo(bx2 - bRad, by1);
  ctx.quadraticCurveTo(bx2, by1, bx2, by1 + bRad);
  ctx.lineTo(bx2, by1 + bLen);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(bx1, by2 - bLen);
  ctx.lineTo(bx1, by2 - bRad);
  ctx.quadraticCurveTo(bx1, by2, bx1 + bRad, by2);
  ctx.lineTo(bx1 + bLen, by2);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(bx2 - bLen, by2);
  ctx.lineTo(bx2 - bRad, by2);
  ctx.quadraticCurveTo(bx2, by2, bx2, by2 - bRad);
  ctx.lineTo(bx2, by2 - bLen);
  ctx.stroke();

  // Bottom divider rule
  ctx.fillStyle = '#000000';
  ctx.fillRect(72, 650, W - 144, 6);

  // Footer text + flanking lines
  const footerText = 'PROPERTY OF THE SM GROUPS®';
  ctx.font = '800 44px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000000';
  ctx.fillText(footerText, W / 2, 718);

  const textW = ctx.measureText(footerText).width;
  const lineGap = 40;
  const lineY = 716;
  ctx.fillRect(72, lineY, W / 2 - textW / 2 - lineGap - 72, 7);
  ctx.fillRect(W / 2 + textW / 2 + lineGap, lineY, W - 72 - (W / 2 + textW / 2 + lineGap), 7);

  return canvas.toDataURL('image/png');
}

export async function downloadAssetStickerPng(asset) {
  const dataUrl = await renderAssetStickerDataUrl(asset);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${String(asset?.assetId || 'TSMG-AS-001').toUpperCase()}_Sticker.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function printAssetStickers(assets = []) {
  if (!assets.length) return;
  const urls = await Promise.all(assets.map((a) => renderAssetStickerDataUrl(a)));
  const win = window.open('', '_blank', 'width=960,height=720');
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>THE SM GROUPS® — Asset Stickers</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #fff; padding: 4mm; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; }
    .sticker { width: 100%; border: 1px dashed #cbd5e1; padding: 2mm; break-inside: avoid; }
    .sticker img { width: 100%; display: block; height: auto; }
    @media print { .sticker { border: none; padding: 0; } }
  </style>
</head>
<body>
  <div class="grid">
    ${urls.map((u) => `<div class="sticker"><img src="${u}" /></div>`).join('')}
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`);
  win.document.close();
}

/**
 * Live interactive React preview of the exact uploaded THE SM GROUPS® sticker
 */
export default function AssetStickerCard({ asset, className = '' }) {
  const [qrSrc, setQrSrc] = useState('');
  const assetId = String(asset?.assetId || 'TSMG-AS-001').toUpperCase();
  const assetName = String(asset?.name || 'Laptop').trim() || 'Asset';
  const dateStr = formatStickerDate(asset?.purchaseDate);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(getAssetQrUrl(assetId), {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' }
    })
      .then((url) => { if (active) setQrSrc(url); })
      .catch(() => {});
    return () => { active = false; };
  }, [assetId]);

  return (
    <div
      className={`w-full aspect-[2/1] bg-white border-[3px] border-black rounded-[18px] px-[4.5%] py-[2.8%] flex flex-col justify-between select-none ${className}`}
      style={{ fontFamily: "'Segoe UI', Arial, sans-serif" }}
    >
      {/* Top Logo */}
      <div className="flex items-center justify-center h-[21%]">
        <img
          src="/sm-groups-hd-logo.png"
          alt="THE SM GROUPS®"
          className="h-full max-w-[54%] object-contain"
        />
      </div>

      {/* Top Divider */}
      <div className="w-full h-[2.5px] bg-black shrink-0" />

      {/* Middle 2-Column Content */}
      <div className="flex items-center justify-between gap-[3.5%] my-[1.8%] flex-1 min-h-0">
        {/* Left 3 Pill Rows */}
        <div className="w-[69%] flex flex-col justify-center gap-[8%]">
          {[
            { label: 'Asset ID', value: assetId },
            { label: 'Asset Name', value: assetName },
            { label: 'Date', value: dateStr }
          ].map((row) => (
            <div
              key={row.label}
              className="flex items-stretch border-[1.8px] border-black rounded-[9px] overflow-hidden bg-white leading-none"
            >
              <div className="w-[33%] bg-black text-white font-bold flex items-center px-[4.5%] py-[2.6%] text-[clamp(9px,1.15vw,15px)] whitespace-nowrap">
                {row.label}
              </div>
              <div className="w-[67%] flex items-center px-[3.5%] py-[2.2%] text-black font-extrabold gap-[3%] min-w-0">
                <span className="text-[clamp(10px,1.25vw,16px)] shrink-0">:</span>
                <span className="text-[clamp(10px,1.25vw,16px)] truncate">{row.value}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Right QR Code + Corner Viewfinder Brackets */}
        <div className="w-[27%] aspect-square relative flex items-center justify-center p-[2.2%]">
          <span className="absolute top-0 left-0 w-[22%] h-[22%] border-t-[4px] border-l-[4px] border-black rounded-tl-[10px]" />
          <span className="absolute top-0 right-0 w-[22%] h-[22%] border-t-[4px] border-r-[4px] border-black rounded-tr-[10px]" />
          <span className="absolute bottom-0 left-0 w-[22%] h-[22%] border-b-[4px] border-l-[4px] border-black rounded-bl-[10px]" />
          <span className="absolute bottom-0 right-0 w-[22%] h-[22%] border-b-[4px] border-r-[4px] border-black rounded-br-[10px]" />
          {qrSrc && (
            <img src={qrSrc} alt={`QR ${assetId}`} className="w-[88%] h-[88%] object-contain" />
          )}
        </div>
      </div>

      {/* Bottom Divider */}
      <div className="w-full h-[2.5px] bg-black shrink-0" />

      {/* Footer Strip */}
      <div className="flex items-center justify-center gap-[3%] pt-[1.2%]">
        <span className="flex-1 h-[2.5px] bg-black" />
        <span className="text-black font-extrabold tracking-[0.03em] text-[clamp(8.5px,1.15vw,15px)] whitespace-nowrap">
          PROPERTY OF THE SM GROUPS®
        </span>
        <span className="flex-1 h-[2.5px] bg-black" />
      </div>
    </div>
  );
}
