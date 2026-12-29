import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOGOS_DIR = path.join(__dirname, '..', 'assets', 'estimation-logos');

const formatCurrency = (amount) =>
  `INR ${(Number(amount) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const formatNum = (amount) =>
  (Number(amount) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

/**
 * Resolves the highest-quality cropped local logo matching the company name,
 * falling back to company.logo (base64 or relative file path).
 */
function resolveCompanyLogo(company) {
  const n = String(company?.name || '').toLowerCase();
  const pick = (file) => {
    const p = path.join(LOGOS_DIR, file);
    return fs.existsSync(p) ? p : null;
  };

  if (n.includes('sri tech') && n.includes('engineering')) {
    return pick('sri-tech-engineering.png');
  }
  if (n.includes('sri tech')) {
    return pick('the-sri-tech.png') || pick('sri-tech-engineering.png');
  }
  if (n.includes('tsmg')) {
    return pick('tsmg-services.png');
  }
  if (n.includes('optime')) {
    return pick('optime.png');
  }
  if (n.includes('venthulir')) {
    return pick('venthulir.png');
  }
  if (n.includes('sm group')) {
    return pick('the-sm-groups.png');
  }

  // Fallback to stored company.logo
  if (company?.logo) {
    try {
      if (company.logo.startsWith('data:image/')) {
        const base64 = company.logo.split(',')[1];
        if (base64) return Buffer.from(base64, 'base64');
      } else {
        const rel = company.logo.replace(/^\/+/, '');
        const candidates = [
          path.join(process.cwd(), rel),
          path.join(process.cwd(), '..', 'ems-frontend', rel),
          path.join(process.cwd(), '..', 'ems-frontend', 'dist', rel)
        ];
        const found = candidates.find((p) => fs.existsSync(p));
        if (found) return found;
      }
    } catch (_) {}
  }
  return null;
}

/**
 * Streams a crisp A4 "Design 3 — Traditional Framed Engineering GST Sheet"
 * Estimation PDF styled like an authentic Tally/Zoho industrial quotation.
 */
export function generateEstimationPdf(estimation, company, stream) {
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: true });
  doc.pipe(stream);

  const pageW = doc.page.width; // 595.28
  const pageH = doc.page.height; // 841.89

  // Outer Frame Coordinates
  const M = 28;
  const X = M;
  const W = pageW - M * 2; // 539.28
  const TOP = M;
  const BOT = pageH - M;

  const ink = '#0f172a';
  const muted = '#475569';
  const frameStroke = '#334155';
  const gridStroke = '#cbd5e1';
  const headerFill = '#f1f5f9';
  const totalFill = '#e2e8f0';

  const logoSource = resolveCompanyLogo(company);

  // Table Column Definitions (total = W = 539.28)
  const cols = [
    { key: 'sno', label: 'S.No', w: 34, align: 'center' },
    { key: 'desc', label: 'ITEM / DESCRIPTION', w: 223.28, align: 'left' },
    { key: 'qty', label: 'QTY', w: 42, align: 'right' },
    { key: 'rate', label: 'RATE', w: 68, align: 'right' },
    { key: 'disc', label: 'DISC%', w: 44, align: 'right' },
    { key: 'tax', label: 'TAX%', w: 44, align: 'right' },
    { key: 'total', label: 'TOTAL', w: 84, align: 'right' }
  ];

  // Helper: Draw outer page frame
  const drawFrame = () => {
    doc.rect(X, TOP, W, BOT - TOP).lineWidth(1).strokeColor(frameStroke).stroke();
  };

  // Helper: Draw Table Header at current Y and return next Y
  const drawTableHeader = (yPos) => {
    const h = 24;
    doc.rect(X, yPos, W, h).fill(headerFill);
    doc.moveTo(X, yPos).lineTo(X + W, yPos).lineWidth(0.8).strokeColor(frameStroke).stroke();
    doc.moveTo(X, yPos + h).lineTo(X + W, yPos + h).lineWidth(0.8).strokeColor(frameStroke).stroke();

    let cx = X;
    doc.font('Helvetica-Bold').fontSize(7.8).fillColor(ink);
    cols.forEach((col, i) => {
      doc.text(col.label, cx + 6, yPos + 8, { width: col.w - 12, align: col.align });
      if (i > 0) {
        doc.moveTo(cx, yPos).lineTo(cx, yPos + h).lineWidth(0.6).strokeColor(gridStroke).stroke();
      }
      cx += col.w;
    });
    return yPos + h;
  };

  // --- PAGE 1 ---
  drawFrame();

  // 1. HEADER BOX (Smart Aspect-Aware HD Logo + Company Info left | ESTIMATION + GSTIN right)
  const headerH = 108;
  const rightBoxX = X + W - 165;
  const nLower = String(company?.name || '').toLowerCase();
  const isWideWordmarkLogo =
    (nLower.includes('sm group') && !nLower.includes('tsmg')) ||
    (nLower.includes('sri tech') && !nLower.includes('engineering')) ||
    nLower.includes('optime');

  // Right Box: ESTIMATION + GSTIN (subtle fill, outer frame re-stroked after)
  doc.rect(rightBoxX, TOP, 165, headerH).fill('#f8fafc');
  doc.moveTo(rightBoxX, TOP).lineTo(rightBoxX, TOP + headerH).lineWidth(0.8).strokeColor(frameStroke).stroke();
  doc.moveTo(X, TOP + headerH).lineTo(X + W, TOP + headerH).lineWidth(0.8).strokeColor(frameStroke).stroke();
  // Re-stroke top & right edges cleanly so fill never clips the outer frame
  doc.moveTo(rightBoxX, TOP).lineTo(X + W, TOP).lineWidth(1).strokeColor(frameStroke).stroke();
  doc.moveTo(X + W, TOP).lineTo(X + W, TOP + headerH).lineWidth(1).strokeColor(frameStroke).stroke();

  if (logoSource && isWideWordmarkLogo) {
    // Wide horizontal wordmark logos (THE SM GROUPS, THE SRI TECH, OPTIME):
    // Render large & sharp at full width ABOVE compact contact details
    const maxLogoW = nLower.includes('optime') ? 130 : 210;
    const maxLogoH = 44;
    try {
      doc.image(logoSource, X + 14, TOP + 12, { fit: [maxLogoW, maxLogoH] });
    } catch (_) {}

    const textW = rightBoxX - (X + 14) - 12;
    let cy = TOP + 61;
    doc.font('Helvetica').fontSize(7.9).fillColor(muted);
    if (company?.address) {
      doc.text(company.address, X + 14, cy, { width: textW, lineGap: 1.4 });
      cy = doc.y + 2;
    }
    const contactParts = [];
    if (company?.phone) contactParts.push(`Ph: ${company.phone}`);
    if (company?.email) contactParts.push(`Email: ${company.email}`);
    if (contactParts.length > 0) {
      doc.text(contactParts.join('  |  '), X + 14, cy, { width: textW });
    }
  } else {
    // Square / Emblem logos (SRI TECH ENGINEERING, TSMG SERVICES, VENTHULIR):
    // Render large & balanced on the left with company name + details beside it
    let infoX = X + 14;
    if (logoSource) {
      try {
        doc.image(logoSource, X + 12, TOP + 12, { fit: [90, 82], valign: 'center' });
        infoX = X + 112;
      } catch (_) {}
    }

    const companyInfoW = rightBoxX - infoX - 10;
    doc.font('Helvetica-Bold').fontSize(12.5).fillColor(ink)
      .text(String(company?.name || 'THE SM GROUPS').toUpperCase(), infoX, TOP + 24, { width: companyInfoW });

    doc.font('Helvetica').fontSize(7.9).fillColor(muted);
    let infoY = doc.y + 4;
    if (company?.address) {
      doc.text(company.address, infoX, infoY, { width: companyInfoW, lineGap: 1.5 });
      infoY = doc.y + 2;
    }
    const contactParts = [];
    if (company?.phone) contactParts.push(`Ph: ${company.phone}`);
    if (company?.email) contactParts.push(`Email: ${company.email}`);
    if (contactParts.length > 0) {
      doc.text(contactParts.join('  |  '), infoX, infoY, { width: companyInfoW, lineGap: 1.5 });
    }
  }

  doc.font('Helvetica-Bold').fontSize(17.5).fillColor(ink)
    .text('ESTIMATION', rightBoxX + 8, TOP + 30, { width: 149, align: 'center' });
  doc.moveTo(rightBoxX + 26, TOP + 55).lineTo(rightBoxX + 139, TOP + 55).lineWidth(0.8).strokeColor('#94a3b8').stroke();
  doc.font('Helvetica-Bold').fontSize(7.9).fillColor(muted)
    .text(company?.gst ? `GSTIN: ${company.gst}` : 'OFFICIAL QUOTATION', rightBoxX + 8, TOP + 63, {
      width: 149,
      align: 'center'
    });

  // 2. METADATA 2-COLUMN BOX (Prepared For | Estimate Details)
  let y = TOP + headerH;
  const metaMidX = X + W * 0.56;

  // Measure height dynamically
  const clientLines = [
    estimation.client?.name || '-',
    estimation.client?.company || '',
    estimation.client?.address || ''
  ].filter(Boolean);

  const estMetaRows = [
    ['Est. No', `:  ${estimation.estimationNumber || '-'}`],
    ['Date', `:  ${formatDate(estimation.createdAt)}`],
    ['Valid Until', `:  ${formatDate(estimation.validUntil)}`]
  ];

  const metaH = Math.max(66, 28 + clientLines.length * 13);
  doc.moveTo(metaMidX, y).lineTo(metaMidX, y + metaH).lineWidth(0.8).strokeColor(frameStroke).stroke();
  doc.moveTo(X, y + metaH).lineTo(X + W, y + metaH).lineWidth(0.8).strokeColor(frameStroke).stroke();

  // Left: Prepared For
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(muted)
    .text('PREPARED FOR', X + 14, y + 10);
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(ink)
    .text(clientLines[0] || '-', X + 14, y + 22, { width: metaMidX - X - 26 });
  doc.font('Helvetica').fontSize(8.2).fillColor(muted);
  clientLines.slice(1).forEach((line) => {
    doc.text(line, X + 14, doc.y + 2, { width: metaMidX - X - 26 });
  });

  // Right: Estimate Details
  let my = y + 13;
  estMetaRows.forEach(([k, v]) => {
    doc.font('Helvetica-Bold').fontSize(8.2).fillColor(muted)
      .text(k, metaMidX + 14, my, { width: 65 });
    doc.font('Helvetica-Bold').fontSize(8.4).fillColor(ink)
      .text(v, metaMidX + 78, my, { width: X + W - metaMidX - 90 });
    my += 16;
  });

  y += metaH;

  // 3. FULL-GRID ITEMS TABLE
  y = drawTableHeader(y);

  const items = Array.isArray(estimation.items) ? estimation.items : [];
  const footerReserve = 185; // space for Bank/Totals box + Signature box

  items.forEach((item, idx) => {
    const descW = cols[1].w - 12;
    doc.font('Helvetica').fontSize(8.4);
    const textH = doc.heightOfString(String(item.description || ''), { width: descW });
    const rowH = Math.max(24, textH + 11);

    if (y + rowH > BOT - footerReserve) {
      doc.addPage();
      drawFrame();
      y = drawTableHeader(TOP);
    }

    // Subtle alternating row tint
    if (idx % 2 === 1) {
      doc.rect(X, y, W, rowH).fill('#fafbfc');
    }

    let cx = X;
    const textY = y + 7;
    const values = [
      String(idx + 1),
      String(item.description || ''),
      String(item.quantity ?? 0),
      formatNum(item.unitPrice),
      `${item.discountPercent ?? 0}%`,
      `${item.taxPercent ?? 0}%`,
      formatNum(item.lineTotal)
    ];

    cols.forEach((col, ci) => {
      doc.font(ci === 6 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8.3)
        .fillColor(ci === 0 ? muted : ink)
        .text(values[ci], cx + 6, textY, { width: col.w - 12, align: col.align });
      if (ci > 0) {
        doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.6).strokeColor(gridStroke).stroke();
      }
      cx += col.w;
    });

    doc.moveTo(X, y + rowH).lineTo(X + W, y + rowH).lineWidth(0.6).strokeColor(gridStroke).stroke();
    y += rowH;
  });

  // Stretch clean empty vertical column rules down to summary box for authentic Tally/GST sheet look
  const summaryBoxH = 98;
  const sigBoxH = 74;
  const summaryTopY = BOT - sigBoxH - summaryBoxH;

  if (y < summaryTopY) {
    let cx = X;
    cols.forEach((col, ci) => {
      if (ci > 0) {
        doc.moveTo(cx, y).lineTo(cx, summaryTopY).lineWidth(0.5).strokeColor('#e2e8f0').stroke();
      }
      cx += col.w;
    });
  }

  // 4. BOTTOM 2-COLUMN SUMMARY BOX (Bank Details left | Totals right)
  const sumY = Math.max(y, summaryTopY);
  const sumMidX = X + W - 210;

  doc.moveTo(X, sumY).lineTo(X + W, sumY).lineWidth(0.9).strokeColor(frameStroke).stroke();
  doc.moveTo(sumMidX, sumY).lineTo(sumMidX, sumY + summaryBoxH).lineWidth(0.8).strokeColor(frameStroke).stroke();
  doc.moveTo(X, sumY + summaryBoxH).lineTo(X + W, sumY + summaryBoxH).lineWidth(0.9).strokeColor(frameStroke).stroke();

  // Left: Bank / Payment Details
  doc.font('Helvetica-Bold').fontSize(8).fillColor(ink)
    .text('BANK / PAYMENT DETAILS', X + 14, sumY + 12);
  doc.font('Helvetica').fontSize(8).fillColor(muted);
  if (company?.bankDetails?.bankName || company?.bankDetails?.accountNumber) {
    const b = company.bankDetails;
    doc.text(`A/C Name :  ${b.accountName || company.name}`, X + 14, sumY + 26, { width: sumMidX - X - 26 });
    doc.text(`Bank         :  ${b.bankName || '-'}  |  Branch: ${b.branchName || '-'}`, X + 14, doc.y + 3, { width: sumMidX - X - 26 });
    doc.text(`A/C No     :  ${b.accountNumber || '-'}  |  IFSC: ${b.ifscCode || '-'}`, X + 14, doc.y + 3, { width: sumMidX - X - 26 });
  } else {
    doc.text('Bank details not configured.', X + 14, sumY + 26);
  }

  // Right: Totals Stack
  let ty = sumY + 11;
  const drawTotalRow = (label, val, bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 9 : 8.4)
      .fillColor(bold ? ink : muted)
      .text(label, sumMidX + 12, ty, { width: 82, align: 'left' });
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 9.5 : 8.4)
      .fillColor(ink)
      .text(val, sumMidX + 94, ty, { width: 104, align: 'right' });
    ty += 18;
  };

  drawTotalRow('Subtotal', formatCurrency(estimation.subtotal));
  drawTotalRow('Discount', `- ${formatCurrency(estimation.discountTotal)}`);
  drawTotalRow('Tax (GST)', formatCurrency(estimation.taxTotal));

  // Grand Total Shaded Row
  const gtY = sumY + summaryBoxH - 28;
  doc.rect(sumMidX + 0.5, gtY, 209, 27.5).fill(totalFill);
  doc.moveTo(sumMidX, gtY).lineTo(X + W, gtY).lineWidth(0.8).strokeColor(frameStroke).stroke();
  doc.font('Helvetica-Bold').fontSize(9).fillColor(ink)
    .text('GRAND TOTAL', sumMidX + 12, gtY + 9, { width: 82, align: 'left' });
  doc.font('Helvetica-Bold').fontSize(10).fillColor(ink)
    .text(formatCurrency(estimation.grandTotal), sumMidX + 94, gtY + 8, { width: 104, align: 'right' });

  // 5. SIGNATURE BOX (2 Equal Columns)
  const sigTopY = sumY + summaryBoxH;
  const sigMidX = X + W / 2;
  doc.moveTo(sigMidX, sigTopY).lineTo(sigMidX, BOT).lineWidth(0.8).strokeColor(frameStroke).stroke();

  // Left signature
  doc.moveTo(X + 46, BOT - 30).lineTo(sigMidX - 46, BOT - 30).lineWidth(0.7).strokeColor('#64748b').stroke();
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ink)
    .text('Team Head Signature', X + 10, BOT - 25, { width: W / 2 - 20, align: 'center' });
  doc.font('Helvetica').fontSize(7.5).fillColor(muted)
    .text('Authorized Signatory', X + 10, BOT - 13, { width: W / 2 - 20, align: 'center' });

  // Right signature
  doc.moveTo(sigMidX + 46, BOT - 30).lineTo(X + W - 46, BOT - 30).lineWidth(0.7).strokeColor('#64748b').stroke();
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ink)
    .text('Accounts Team Head Signature', sigMidX + 10, BOT - 25, { width: W / 2 - 20, align: 'center' });
  doc.font('Helvetica').fontSize(7.5).fillColor(muted)
    .text('Approved By', sigMidX + 10, BOT - 13, { width: W / 2 - 20, align: 'center' });

  doc.end();
}
