import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { resolveAssetBranding } from '../utils/assetBrands';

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

// Exact shared geometry (1600 × 800 — 2:1 print sticker ratio, generous airy spacing!)
const W = 1600;
const H = 800;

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

const getSvgFontSize = (text, baseSize = 46, maxChars = 18) => {
  const len = String(text || '').length;
  if (len <= maxChars) return baseSize;
  return Math.max(26, Math.round((baseSize * maxChars) / len));
};

// Shared Pill Row Dimensions (extra-wide black label cap so "Asset Name" ALWAYS breathes cleanly!)
const PILL_X = 76;
const PILL_W = 1044;
const PILL_H = 88;
const PILL_GAP = 32;
const PILL_START_Y = 278;
const LABEL_W = 368; // fits "Asset Name" comfortably with generous left & right padding!

const QR_BOX = 308;
const QR_X = 1204;
const QR_Y = 286;
const QR_PAD = 12; // tight, even 12px quiet-zone between QR and corner brackets!
const BRACKET_LEN = 58;
const BRACKET_RAD = 22;

/**
 * Pure Canvas 1600×800 (300-DPI print quality) sticker PNG generator
 * Identical coordinate-for-coordinate to the live SVG preview!
 */
export async function renderAssetStickerDataUrl(asset) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Pure white background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Outer thick rounded black frame
  drawRoundedRect(ctx, 20, 20, W - 40, H - 40, 48);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#000000';
  ctx.stroke();

  // Top company logo (dynamic per selected brand — sharp, centered with generous vertical margin)
  const branding = resolveAssetBranding(asset);
  const logoSrc = branding.companyLogo;
  const footerText = branding.footerText;

  try {
    const logo = await loadImage(logoSrc);
    const maxW = 860;
    const maxH = 160;
    const scale = Math.min(maxW / logo.width, maxH / logo.height);
    const lw = logo.width * scale;
    const lh = logo.height * scale;
    ctx.drawImage(logo, (W - lw) / 2, 42 + (maxH - lh) / 2, lw, lh);
  } catch {
    ctx.fillStyle = '#DC2C2B';
    ctx.font = 'bold 68px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(branding.companyName, W / 2, 122);
  }

  // Top horizontal divider rule
  ctx.fillStyle = '#000000';
  ctx.fillRect(76, 224, W - 152, 5);

  const assetId = String(asset?.assetId || 'TSMG-AS-001').toUpperCase();
  const assetName = String(asset?.name || 'Laptop').trim() || 'Asset';
  const dateStr = formatStickerDate(asset?.purchaseDate);

  const rows = [
    { label: 'Asset ID', value: assetId },
    { label: 'Asset Name', value: assetName },
    { label: 'Date', value: dateStr }
  ];

  rows.forEach((row, idx) => {
    const py = PILL_START_Y + idx * (PILL_H + PILL_GAP);

    // Outer rounded pill
    drawRoundedRect(ctx, PILL_X, py, PILL_W, PILL_H, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    // Solid black left label cap
    drawLeftCapRoundedRect(ctx, PILL_X, py, LABEL_W, PILL_H, 18);
    ctx.fillStyle = '#000000';
    ctx.fill();

    // Label text (white bold, crisp padding)
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 42px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.label, PILL_X + 40, py + PILL_H / 2 + 1);

    // Colon separator
    ctx.fillStyle = '#000000';
    ctx.font = '800 46px "Segoe UI", Arial, sans-serif';
    ctx.fillText(':', PILL_X + LABEL_W + 30, py + PILL_H / 2);

    // Dynamic value (auto-shrinks if long!)
    let fontSize = 46;
    const maxValW = PILL_W - LABEL_W - 108;
    ctx.font = `800 ${fontSize}px "Segoe UI", Arial, sans-serif`;
    while (ctx.measureText(row.value).width > maxValW && fontSize > 24) {
      fontSize -= 2;
      ctx.font = `800 ${fontSize}px "Segoe UI", Arial, sans-serif`;
    }
    ctx.fillText(row.value, PILL_X + LABEL_W + 76, py + PILL_H / 2 + 1, maxValW);
  });

  // Right QR Code + 4 sleek rounded black corner brackets
  const qrDataUrl = await QRCode.toDataURL(getAssetQrUrl(assetId), {
    width: 600,
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' }
  });
  const qrImg = await loadImage(qrDataUrl);
  ctx.drawImage(qrImg, QR_X + QR_PAD, QR_Y + QR_PAD, QR_BOX - QR_PAD * 2, QR_BOX - QR_PAD * 2);

  const bLen = BRACKET_LEN;
  const bRad = BRACKET_RAD;
  const bx1 = QR_X;
  const by1 = QR_Y;
  const bx2 = QR_X + QR_BOX;
  const by2 = QR_Y + QR_BOX;

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 12;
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

  // Bottom horizontal divider rule
  ctx.fillStyle = '#000000';
  ctx.fillRect(76, 654, W - 152, 5);

  // Footer text + dynamic flanking lines (auto-scales if company name is long!)
  let footerFontSize = 42;
  const maxFooterTextW = 1120;
  ctx.font = `800 ${footerFontSize}px "Segoe UI", Arial, sans-serif`;
  while (ctx.measureText(footerText).width > maxFooterTextW && footerFontSize > 26) {
    footerFontSize -= 2;
    ctx.font = `800 ${footerFontSize}px "Segoe UI", Arial, sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000000';
  ctx.fillText(footerText, W / 2, 718);

  const textW = ctx.measureText(footerText).width;
  const lineGap = 40;
  const leftLineW = Math.max(40, W / 2 - textW / 2 - lineGap - 76);
  const rightLineX = W / 2 + textW / 2 + lineGap;
  const rightLineW = Math.max(40, W - 76 - rightLineX);
  ctx.fillRect(76, 715, leftLineW, 6);
  ctx.fillRect(rightLineX, 715, rightLineW, 6);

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
 * Pixel-exact scalable SVG preview — NEVER clips or cramps at ANY screen width!
 * Exact same 1600×800 geometry as the downloaded 300-DPI PNG.
 */
export default function AssetStickerCard({ asset, className = '' }) {
  const [qrSrc, setQrSrc] = useState('');
  const branding = resolveAssetBranding(asset);
  const assetId = String(asset?.assetId || 'TSMG-AS-001').toUpperCase();
  const assetName = String(asset?.name || 'Laptop').trim() || 'Asset';
  const dateStr = formatStickerDate(asset?.purchaseDate);
  const footerText = branding.footerText;
  const footerFontSize = getSvgFontSize(footerText, 42, 30);
  const approxFooterW = Math.min(1120, Math.round(footerText.length * footerFontSize * 0.62));
  const footerLineGap = 40;
  const leftLineW = Math.max(48, Math.round(W / 2 - approxFooterW / 2 - footerLineGap - 76));
  const rightLineX = Math.round(W / 2 + approxFooterW / 2 + footerLineGap);
  const rightLineW = Math.max(48, W - 76 - rightLineX);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(getAssetQrUrl(assetId), {
      width: 600,
      margin: 0,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' }
    })
      .then((url) => { if (active) setQrSrc(url); })
      .catch(() => {});
    return () => { active = false; };
  }, [assetId]);

  const rows = [
    { label: 'Asset ID', value: assetId },
    { label: 'Asset Name', value: assetName },
    { label: 'Date', value: dateStr }
  ];

  // Corner bracket coordinates (snug, even fit around QR code)
  const bLen = BRACKET_LEN;
  const bRad = BRACKET_RAD;
  const bx1 = QR_X;
  const by1 = QR_Y;
  const bx2 = QR_X + QR_BOX;
  const by2 = QR_Y + QR_BOX;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`w-full h-auto block ${className}`}
      role="img"
      aria-label={`${branding.companyName} Asset Sticker ${assetId}`}
      style={{ fontFamily: "'Segoe UI', Arial, sans-serif" }}
    >
      {/* Pure white background + outer thick rounded black frame */}
      <rect x="20" y="20" width={W - 40} height={H - 40} rx="48" ry="48" fill="#FFFFFF" stroke="#000000" strokeWidth="10" />

      {/* Centered HD Company Logo (dynamic per brand) */}
      <image
        href={branding.companyLogo}
        x={(W - 860) / 2}
        y="42"
        width="860"
        height="160"
        preserveAspectRatio="xMidYMid meet"
      />

      {/* Top horizontal divider */}
      <rect x="76" y="224" width={W - 152} height="5" fill="#000000" />

      {/* Left 3 Generous Rounded Pill Rows */}
      {rows.map((row, idx) => {
        const py = PILL_START_Y + idx * (PILL_H + PILL_GAP);
        const midY = py + PILL_H / 2 + 2;
        const valSize = getSvgFontSize(row.value, 46, 18);
        return (
          <g key={row.label}>
            {/* Rounded outer pill border */}
            <rect
              x={PILL_X}
              y={py}
              width={PILL_W}
              height={PILL_H}
              rx="18"
              ry="18"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="3.5"
            />
            {/* Solid black left cap with matching left radius */}
            <path
              d={`M ${PILL_X + 18} ${py} H ${PILL_X + LABEL_W} V ${py + PILL_H} H ${PILL_X + 18} Q ${PILL_X} ${py + PILL_H} ${PILL_X} ${py + PILL_H - 18} V ${py + 18} Q ${PILL_X} ${py} ${PILL_X + 18} ${py} Z`}
              fill="#000000"
            />
            {/* Label */}
            <text
              x={PILL_X + 40}
              y={midY}
              fill="#FFFFFF"
              fontSize="42"
              fontWeight="700"
              dominantBaseline="central"
            >
              {row.label}
            </text>
            {/* Colon */}
            <text
              x={PILL_X + LABEL_W + 30}
              y={midY - 2}
              fill="#000000"
              fontSize="46"
              fontWeight="800"
              dominantBaseline="central"
            >
              :
            </text>
            {/* Dynamic Value */}
            <text
              x={PILL_X + LABEL_W + 76}
              y={midY}
              fill="#000000"
              fontSize={valSize}
              fontWeight="800"
              dominantBaseline="central"
            >
              {row.value}
            </text>
          </g>
        );
      })}

      {/* Right QR Code + 4 Rounded Corner Brackets */}
      {qrSrc && (
        <image
          href={qrSrc}
          x={QR_X + QR_PAD}
          y={QR_Y + QR_PAD}
          width={QR_BOX - QR_PAD * 2}
          height={QR_BOX - QR_PAD * 2}
          preserveAspectRatio="xMidYMid meet"
        />
      )}
      <path
        d={`M ${bx1} ${by1 + bLen} V ${by1 + bRad} Q ${bx1} ${by1} ${bx1 + bRad} ${by1} H ${bx1 + bLen}`}
        fill="none"
        stroke="#000000"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d={`M ${bx2 - bLen} ${by1} H ${bx2 - bRad} Q ${bx2} ${by1} ${bx2} ${by1 + bRad} V ${by1 + bLen}`}
        fill="none"
        stroke="#000000"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d={`M ${bx1} ${by2 - bLen} V ${by2 - bRad} Q ${bx1} ${by2} ${bx1 + bRad} ${by2} H ${bx1 + bLen}`}
        fill="none"
        stroke="#000000"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d={`M ${bx2 - bLen} ${by2} H ${bx2 - bRad} Q ${bx2} ${by2} ${bx2} ${by2 - bRad} V ${by2 - bLen}`}
        fill="none"
        stroke="#000000"
        strokeWidth="12"
        strokeLinecap="round"
      />

      {/* Bottom horizontal divider */}
      <rect x="76" y="654" width={W - 152} height="5" fill="#000000" />

      {/* Footer dynamic flanking bars + crisp centered text */}
      <rect x="76" y="715" width={leftLineW} height="6" fill="#000000" />
      <text
        x={W / 2}
        y="718"
        textAnchor="middle"
        fill="#000000"
        fontSize={footerFontSize}
        fontWeight="800"
        letterSpacing="1.2"
        dominantBaseline="central"
      >
        {footerText}
      </text>
      <rect x={rightLineX} y="715" width={rightLineW} height="6" fill="#000000" />
    </svg>
  );
}
