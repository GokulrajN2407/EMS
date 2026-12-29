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
 * Exact Design 3 — Traditional Framed Engineering GST Sheet
 * Bold jet-black borders, larger punchy typography, separated inner boxes with breathing gaps,
 * inset ESTIMATION / GSTIN box, crisp full-grid items table, and row-divided totals.
 */
export function generateEstimationPdf(estimation, company, stream) {
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: true });
  doc.pipe(stream);

  const pageW = doc.page.width; // 595.28
  const pageH = doc.page.height; // 841.89

  // Outer Frame & Inner Box Geometry
  const FM = 22;
  const PAD = 10;
  const GAP = 10;
  const BX = FM + PAD; // 32
  const BW = pageW - (FM + PAD) * 2; // 531.28
  const F_TOP = FM;
  const F_BOT = pageH - FM;
  const INNER_TOP = FM + PAD;
  const INNER_BOT = F_BOT - PAD;

  // High-contrast crisp pure-black print colors
  const ink = '#000000';
  const bodyInk = '#000000';
  const borderCol = '#000000';
  const rowDivider = '#4b5563';
  const subtleFill = '#eef2f6';
  const grandFill = '#f3f4f6';

  const logoSource = resolveCompanyLogo(company);
  const nLower = String(company?.name || '').toLowerCase();
  const isWideWordmarkLogo =
    (nLower.includes('sm group') && !nLower.includes('tsmg')) ||
    (nLower.includes('sri tech') && !nLower.includes('engineering')) ||
    nLower.includes('optime');

  const cols = [
    { key: 'sno', label: 'S.No', w: 38, align: 'center' },
    { key: 'desc', label: 'Item / Description', w: 223.28, align: 'center' },
    { key: 'qty', label: 'Qty', w: 40, align: 'center' },
    { key: 'rate', label: 'Rate', w: 66, align: 'right' },
    { key: 'disc', label: 'Disc%', w: 42, align: 'center' },
    { key: 'tax', label: 'Tax%', w: 42, align: 'center' },
    { key: 'total', label: 'Total', w: 80, align: 'right' }
  ];

  const drawOuterFrame = () => {
    doc.rect(FM, F_TOP, pageW - FM * 2, F_BOT - F_TOP)
      .lineWidth(1.6)
      .strokeColor(borderCol)
      .stroke();
  };

  const drawBox = (x, y, w, h, lw = 1.05) => {
    doc.rect(x, y, w, h).lineWidth(lw).strokeColor(borderCol).stroke();
  };

  const drawTableHeader = (yPos) => {
    const h = 30;
    doc.rect(BX, yPos, BW, h).fill(subtleFill);
    drawBox(BX, yPos, BW, h, 1.05);
    let cx = BX;
    doc.font('Helvetica-Bold').fontSize(10.4).fillColor(ink);
    cols.forEach((col, i) => {
      doc.text(col.label, cx + 4, yPos + 9.5, { width: col.w - 8, align: col.align });
      if (i > 0) {
        doc.moveTo(cx, yPos).lineTo(cx, yPos + h).lineWidth(0.95).strokeColor(borderCol).stroke();
      }
      cx += col.w;
    });
    return yPos + h;
  };

  // --- PAGE 1 ---
  drawOuterFrame();

  // BOX 1: HEADER BOX
  let y = INNER_TOP;
  const headerH = isWideWordmarkLogo ? 128 : 104;
  drawBox(BX, y, BW, headerH, 1.05);

  // Inset ESTIMATION / GSTIN Box on the right
  const estBoxW = 138;
  const estBoxH = 54;
  const estBoxX = Math.round(BX + BW - estBoxW - 10);
  const estBoxY = Math.round(y + (headerH - estBoxH) / 2);
  doc.rect(estBoxX, estBoxY, estBoxW, estBoxH).lineWidth(1.05).strokeColor(borderCol).stroke();
  doc.font('Helvetica-Bold').fontSize(16.5).fillColor(ink)
    .text('ESTIMATION', estBoxX + 4, estBoxY + 12, { width: estBoxW - 8, align: 'center' });
  doc.font('Helvetica-Bold').fontSize(8.1).fillColor(bodyInk)
    .text(company?.gst ? `GSTIN: ${company.gst}` : 'OFFICIAL QUOTATION', estBoxX + 4, estBoxY + 35, {
      width: estBoxW - 8,
      align: 'center'
    });

  // Left: Company Logo + Bold Details
  const leftAreaW = estBoxX - BX - 18;
  if (logoSource && isWideWordmarkLogo) {
    const maxW = nLower.includes('optime') ? 160 : 255;
    const maxH = nLower.includes('optime') ? 48 : 54;
    try {
      doc.image(logoSource, BX + 14, y + 10, { fit: [maxW, maxH], align: 'left', valign: 'center' });
    } catch (_) {}
    doc.font('Helvetica').fontSize(10.6).fillColor(ink);
    let cy = y + maxH + 16;
    if (company?.address) {
      doc.text(company.address, BX + 14, cy, { width: leftAreaW, lineGap: 1.8 });
      cy = doc.y + 2.5;
    }
    if (company?.phone) {
      doc.text(`Ph: ${company.phone}`, BX + 14, cy, { width: leftAreaW });
      cy = doc.y + 2;
    }
    if (company?.email) {
      doc.text(`Email: ${company.email}`, BX + 14, cy, { width: leftAreaW });
    }
  } else {
    let infoX = BX + 14;
    if (logoSource) {
      try {
        const logoBoxW = 82;
        const logoBoxH = 68;
        const logoY = Math.round(y + (headerH - logoBoxH) / 2);
        doc.image(logoSource, BX + 12, logoY, { fit: [logoBoxW, logoBoxH] });
        infoX = BX + 102;
      } catch (_) {}
    }
    const infoW = estBoxX - infoX - 8;
    doc.font('Helvetica-Bold').fontSize(16.5).fillColor(ink)
      .text(String(company?.name || 'THE SM GROUPS').toUpperCase(), infoX, y + 18, { width: infoW });
    doc.font('Helvetica').fontSize(10.6).fillColor(ink);
    let iy = doc.y + 4;
    if (company?.address) {
      doc.text(company.address, infoX, iy, { width: infoW, lineGap: 1.8 });
      iy = doc.y + 2;
    }
    if (company?.phone) {
      doc.text(`Ph: ${company.phone}`, infoX, iy, { width: infoW });
      iy = doc.y + 1.5;
    }
    if (company?.email) {
      doc.text(`Email: ${company.email}`, infoX, iy, { width: infoW });
    }
  }

  y += headerH + GAP;

  // BOX 2: METADATA 2-COLUMN BOX
  const metaMidX = BX + BW * 0.5;
  const clientParts = [
    estimation.client?.name || '',
    estimation.client?.company || '',
    estimation.client?.address || ''
  ].filter(Boolean);
  const clientText = clientParts.join(', ') || '-';
  doc.font('Helvetica').fontSize(9.5);
  const clientH = doc.heightOfString(clientText, { width: metaMidX - BX - 24 });
  const metaH = Math.max(72, 34 + clientH + 14);

  drawBox(BX, y, BW, metaH, 1.05);
  doc.moveTo(metaMidX, y).lineTo(metaMidX, y + metaH).lineWidth(0.95).strokeColor(borderCol).stroke();

  // Left: PREPARED FOR
  doc.font('Helvetica-Bold').fontSize(9.6).fillColor(ink).text('PREPARED FOR:', BX + 13, y + 14);
  doc.font('Helvetica').fontSize(9.5).fillColor(bodyInk)
    .text(clientText, BX + 13, y + 32, { width: metaMidX - BX - 26, lineGap: 2 });

  // Right: Est. No / Date / Valid Until
  const metaRows = [
    ['Est. No:', estimation.estimationNumber || '-'],
    ['Date:', formatDate(estimation.createdAt)],
    ['Valid Until:', formatDate(estimation.validUntil)]
  ];
  let my = y + 13;
  metaRows.forEach(([lbl, val]) => {
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(ink).text(lbl, metaMidX + 13, my, { continued: true });
    doc.font('Helvetica').fillColor(bodyInk).text(` ${val}`);
    my += 19;
  });

  y += metaH + GAP;

  // BOX 3: ITEMS TABLE BOX
  const tableStartY = y;
  y = drawTableHeader(tableStartY);

  const items = Array.isArray(estimation.items) ? estimation.items : [];
  const sigBoxH = 78;
  const sumBoxH = 114;
  const tableBottomY = INNER_BOT - sigBoxH - GAP - sumBoxH - GAP;

  items.forEach((item, idx) => {
    const descW = cols[1].w - 14;
    doc.font('Helvetica').fontSize(10.5);
    const textH = doc.heightOfString(String(item.description || ''), { width: descW });
    const rowH = Math.ceil(Math.max(30, textH + 14));

    if (y + rowH > tableBottomY) {
      doc.moveTo(BX, y).lineTo(BX + BW, y).lineWidth(1.05).strokeColor(borderCol).stroke();
      doc.addPage();
      drawOuterFrame();
      y = drawTableHeader(INNER_TOP);
    }

    let cx = BX;
    const textY = Math.round(y + 9);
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
      const align = ci === 1 ? 'left' : col.align;
      const drawX = Math.round(cx + 6);
      doc.font(ci === 6 ? 'Helvetica-Bold' : 'Helvetica').fontSize(10.5).fillColor(ink)
        .text(values[ci], drawX, textY, { width: col.w - 12, align, lineBreak: ci === 1 });
      if (ci > 0) {
        doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.95).strokeColor(borderCol).stroke();
      }
      cx += col.w;
    });

    doc.moveTo(BX, y).lineTo(BX, y + rowH).lineWidth(1.05).strokeColor(borderCol).stroke();
    doc.moveTo(BX + BW, y).lineTo(BX + BW, y + rowH).lineWidth(1.05).strokeColor(borderCol).stroke();
    y += rowH;
  });

  // Stretch crisp column rules all the way to tableBottomY
  const actualTableBot = Math.max(y, tableBottomY);
  if (y < actualTableBot) {
    let cx = BX;
    cols.forEach((col, ci) => {
      if (ci > 0) {
        doc.moveTo(cx, y).lineTo(cx, actualTableBot).lineWidth(0.95).strokeColor(borderCol).stroke();
      }
      cx += col.w;
    });
    doc.moveTo(BX, y).lineTo(BX, actualTableBot).lineWidth(1.05).strokeColor(borderCol).stroke();
    doc.moveTo(BX + BW, y).lineTo(BX + BW, actualTableBot).lineWidth(1.05).strokeColor(borderCol).stroke();
  }
  doc.moveTo(BX, actualTableBot).lineTo(BX + BW, actualTableBot).lineWidth(1.05).strokeColor(borderCol).stroke();

  // BOX 4: BANK / PAYMENT DETAILS (Left) + ROW-DIVIDED TOTALS (Right)
  const sumY = actualTableBot + GAP;
  const sumMidX = BX + BW * 0.5;
  drawBox(BX, sumY, BW, sumBoxH, 1.05);
  doc.moveTo(sumMidX, sumY).lineTo(sumMidX, sumY + sumBoxH).lineWidth(0.95).strokeColor(borderCol).stroke();

  // Left: Bank Details
  doc.font('Helvetica-Bold').fontSize(10.2).fillColor(ink).text('BANK / PAYMENT DETAILS:', BX + 13, sumY + 13);
  doc.font('Helvetica').fontSize(9.5).fillColor(ink);
  let by = sumY + 31;
  if (company?.bankDetails?.bankName || company?.bankDetails?.accountNumber) {
    const b = company.bankDetails;
    const bankLines = [
      `A/C Name: ${b.accountName || company.name}`,
      `Bank: ${b.bankName || '-'}`,
      `Branch: ${b.branchName || '-'}`,
      `A/C No: ${b.accountNumber || '-'}`,
      `IFSC: ${b.ifscCode || '-'}`
    ];
    bankLines.forEach((line) => {
      doc.text(line, BX + 13, by, { width: sumMidX - BX - 24 });
      by += 15.5;
    });
  } else {
    doc.text('Bank details not configured.', BX + 13, by);
  }

  // Right: 4 Equal Row-Divided Total Rows
  const tRowH = sumBoxH / 4; // 28.5
  const totalRows = [
    { label: 'Subtotal', val: formatCurrency(estimation.subtotal), bold: false },
    { label: 'Discount', val: `- ${formatCurrency(estimation.discountTotal)}`, bold: false },
    { label: 'Tax (GST)', val: formatCurrency(estimation.taxTotal), bold: false },
    { label: 'GRAND TOTAL:', val: formatCurrency(estimation.grandTotal), bold: true }
  ];

  totalRows.forEach((tr, ri) => {
    const ry = sumY + ri * tRowH;
    if (tr.bold) {
      doc.rect(sumMidX + 0.6, ry + 0.5, BW / 2 - 1.2, tRowH - 1.1).fill(grandFill);
    }
    if (ri > 0) {
      doc.moveTo(sumMidX, ry).lineTo(BX + BW, ry).lineWidth(tr.bold ? 1.0 : 0.7).strokeColor(tr.bold ? borderCol : rowDivider).stroke();
    }
    doc.font(tr.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(tr.bold ? 11 : 9.8)
      .fillColor(ink)
      .text(tr.label, sumMidX + 13, ry + 9, { width: 105, align: 'left' })
      .text(tr.val, sumMidX + 114, ry + 9, { width: BW / 2 - 127, align: 'right' });
  });

  // BOX 5: STANDALONE 2-COLUMN SIGNATURE BOX
  const sigY = sumY + sumBoxH + GAP;
  const sigMidX = BX + BW / 2;
  drawBox(BX, sigY, BW, sigBoxH, 1.05);
  doc.moveTo(sigMidX, sigY).lineTo(sigMidX, sigY + sigBoxH).lineWidth(0.95).strokeColor(borderCol).stroke();

  doc.font('Helvetica').fontSize(9.5).fillColor(ink)
    .text('Team Head Signature / Authorized Signatory', BX + 10, sigY + sigBoxH - 22, {
      width: BW / 2 - 20,
      align: 'center'
    })
    .text('Accounts Team Head Signature / Approved By', sigMidX + 10, sigY + sigBoxH - 22, {
      width: BW / 2 - 20,
      align: 'center'
    });

  doc.end();
}
