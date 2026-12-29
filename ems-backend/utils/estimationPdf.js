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
 * Outer crisp frame + 5 cleanly separated bordered boxes with breathing gaps,
 * inset ESTIMATION/GSTIN box, full uniform accounting grid, and row-divided totals.
 */
export function generateEstimationPdf(estimation, company, stream) {
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: true });
  doc.pipe(stream);

  const pageW = doc.page.width; // 595.28
  const pageH = doc.page.height; // 841.89

  // Outer Frame
  const FM = 24; // outer frame margin from paper edge
  const PAD = 10; // inner breathing margin between outer frame and inner boxes
  const GAP = 10; // crisp white gap between separated section boxes
  const BX = FM + PAD; // 34
  const BW = pageW - (FM + PAD) * 2; // 527.28
  const F_TOP = FM;
  const F_BOT = pageH - FM;
  const INNER_TOP = FM + PAD;
  const INNER_BOT = F_BOT - PAD;

  const ink = '#111827';
  const bodyInk = '#1f2937';
  const borderCol = '#334155';
  const subtleFill = '#f1f5f9';
  const grandFill = '#f8fafc';

  const logoSource = resolveCompanyLogo(company);
  const nLower = String(company?.name || '').toLowerCase();
  const isWideWordmarkLogo =
    (nLower.includes('sm group') && !nLower.includes('tsmg')) ||
    (nLower.includes('sri tech') && !nLower.includes('engineering')) ||
    nLower.includes('optime');

  const cols = [
    { key: 'sno', label: 'S.No', w: 36, align: 'center' },
    { key: 'desc', label: 'Item / Description', w: 223.28, align: 'center' },
    { key: 'qty', label: 'Qty', w: 40, align: 'center' },
    { key: 'rate', label: 'Rate', w: 66, align: 'right' },
    { key: 'disc', label: 'Disc%', w: 42, align: 'center' },
    { key: 'tax', label: 'Tax%', w: 42, align: 'center' },
    { key: 'total', label: 'Total', w: 78, align: 'right' }
  ];

  const drawOuterFrame = () => {
    doc.rect(FM, F_TOP, pageW - FM * 2, F_BOT - F_TOP)
      .lineWidth(1.2)
      .strokeColor(borderCol)
      .stroke();
  };

  const drawBox = (x, y, w, h, lw = 0.9) => {
    doc.rect(x, y, w, h).lineWidth(lw).strokeColor(borderCol).stroke();
  };

  const drawTableHeader = (yPos) => {
    const h = 25;
    doc.rect(BX, yPos, BW, h).fill(subtleFill);
    drawBox(BX, yPos, BW, h, 0.9);
    let cx = BX;
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ink);
    cols.forEach((col, i) => {
      doc.text(col.label, cx + 4, yPos + 8, { width: col.w - 8, align: col.align });
      if (i > 0) {
        doc.moveTo(cx, yPos).lineTo(cx, yPos + h).lineWidth(0.7).strokeColor(borderCol).stroke();
      }
      cx += col.w;
    });
    return yPos + h;
  };

  // --- START PAGE 1 ---
  drawOuterFrame();

  // BOX 1: HEADER BOX (with inset ESTIMATION / GSTIN bordered box inside!)
  let y = INNER_TOP;
  const headerH = isWideWordmarkLogo ? 96 : 86;
  drawBox(BX, y, BW, headerH, 0.9);

  // Inset ESTIMATION / GSTIN Box on the right
  const estBoxW = 148;
  const estBoxH = 48;
  const estBoxX = BX + BW - estBoxW - 14;
  const estBoxY = y + (headerH - estBoxH) / 2;
  doc.rect(estBoxX, estBoxY, estBoxW, estBoxH).lineWidth(0.9).strokeColor(borderCol).stroke();
  doc.font('Helvetica-Bold').fontSize(15).fillColor(ink)
    .text('ESTIMATION', estBoxX + 4, estBoxY + 11, { width: estBoxW - 8, align: 'center' });
  doc.font('Helvetica').fontSize(7.6).fillColor(bodyInk)
    .text(company?.gst ? `GSTIN: ${company.gst}` : 'OFFICIAL QUOTATION', estBoxX + 4, estBoxY + 31, {
      width: estBoxW - 8,
      align: 'center'
    });

  // Left: Company Logo + Details
  const leftAreaW = estBoxX - BX - 20;
  if (logoSource && isWideWordmarkLogo) {
    // Wide wordmark logo cleanly above address/contact
    const maxW = nLower.includes('optime') ? 130 : 200;
    try {
      doc.image(logoSource, BX + 14, y + 10, { fit: [maxW, 40] });
    } catch (_) {}
    doc.font('Helvetica').fontSize(7.8).fillColor(bodyInk);
    let cy = y + 55;
    if (company?.address) {
      doc.text(company.address, BX + 14, cy, { width: leftAreaW, lineGap: 1.5 });
      cy = doc.y + 2;
    }
    const parts = [];
    if (company?.phone) parts.push(`Ph: ${company.phone}`);
    if (company?.email) parts.push(`Email: ${company.email}`);
    if (parts.length) doc.text(parts.join('  |  '), BX + 14, cy, { width: leftAreaW });
  } else {
    // Square / Emblem logo left + Name / Address / Contact right
    let infoX = BX + 14;
    if (logoSource) {
      try {
        doc.image(logoSource, BX + 12, y + 9, { fit: [72, headerH - 18], valign: 'center' });
        infoX = BX + 96;
      } catch (_) {}
    }
    const infoW = estBoxX - infoX - 10;
    doc.font('Helvetica-Bold').fontSize(12).fillColor(ink)
      .text(String(company?.name || 'THE SM GROUPS').toUpperCase(), infoX, y + 19, { width: infoW });
    doc.font('Helvetica').fontSize(7.8).fillColor(bodyInk);
    let iy = doc.y + 3;
    if (company?.address) {
      doc.text(company.address, infoX, iy, { width: infoW, lineGap: 1.5 });
      iy = doc.y + 2;
    }
    const parts = [];
    if (company?.phone) parts.push(`Ph: ${company.phone}`);
    if (company?.email) parts.push(`Email: ${company.email}`);
    if (parts.length) doc.text(parts.join('  |  '), infoX, iy, { width: infoW });
  }

  y += headerH + GAP;

  // BOX 2: METADATA 2-COLUMN BOX (PREPARED FOR | Est No / Date / Valid Until)
  const metaMidX = BX + BW * 0.5;
  const clientParts = [
    estimation.client?.name || '',
    estimation.client?.company || '',
    estimation.client?.address || ''
  ].filter(Boolean);
  const clientText = clientParts.join(', ') || '-';
  doc.font('Helvetica').fontSize(8.8);
  const clientH = doc.heightOfString(clientText, { width: metaMidX - BX - 24 });
  const metaH = Math.max(66, Math.max(30 + clientH + 14, 66));

  drawBox(BX, y, BW, metaH, 0.9);
  doc.moveTo(metaMidX, y).lineTo(metaMidX, y + metaH).lineWidth(0.8).strokeColor(borderCol).stroke();

  // Left: PREPARED FOR
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ink).text('PREPARED FOR:', BX + 12, y + 14);
  doc.font('Helvetica').fontSize(8.8).fillColor(bodyInk)
    .text(clientText, BX + 12, y + 29, { width: metaMidX - BX - 24, lineGap: 2 });

  // Right: Est. No / Date / Valid Until
  const metaRows = [
    ['Est. No:', estimation.estimationNumber || '-'],
    ['Date:', formatDate(estimation.createdAt)],
    ['Valid Until:', formatDate(estimation.validUntil)]
  ];
  let my = y + 13;
  metaRows.forEach(([lbl, val]) => {
    doc.font('Helvetica-Bold').fontSize(8.4).fillColor(ink).text(lbl, metaMidX + 12, my, { continued: true });
    doc.font('Helvetica').fillColor(bodyInk).text(` ${val}`);
    my += 17;
  });

  y += metaH + GAP;

  // BOX 3: ITEMS TABLE BOX (Full crisp vertical & horizontal borders!)
  const tableStartY = y;
  y = drawTableHeader(tableStartY);

  const items = Array.isArray(estimation.items) ? estimation.items : [];
  const sigBoxH = 74;
  const sumBoxH = 104;
  const tableBottomY = INNER_BOT - sigBoxH - GAP - sumBoxH - GAP;

  items.forEach((item, idx) => {
    const descW = cols[1].w - 14;
    doc.font('Helvetica').fontSize(8.4);
    const textH = doc.heightOfString(String(item.description || ''), { width: descW });
    const rowH = Math.max(25, textH + 11);

    if (y + rowH > tableBottomY) {
      // Close current page table box cleanly
      doc.moveTo(BX, y).lineTo(BX + BW, y).lineWidth(0.9).strokeColor(borderCol).stroke();
      doc.addPage();
      drawOuterFrame();
      y = drawTableHeader(INNER_TOP);
    }

    let cx = BX;
    const textY = y + 8;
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
      doc.font('Helvetica').fontSize(8.4).fillColor(ink)
        .text(values[ci], cx + 6, textY, { width: col.w - 12, align });
      if (ci > 0) {
        doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.7).strokeColor(borderCol).stroke();
      }
      cx += col.w;
    });

    // Left & right border of row
    doc.moveTo(BX, y).lineTo(BX, y + rowH).lineWidth(0.9).strokeColor(borderCol).stroke();
    doc.moveTo(BX + BW, y).lineTo(BX + BW, y + rowH).lineWidth(0.9).strokeColor(borderCol).stroke();
    doc.moveTo(BX, y + rowH).lineTo(BX + BW, y + rowH).lineWidth(0.5).strokeColor('#cbd5e1').stroke();
    y += rowH;
  });

  // Stretch clean crisp vertical column borders all the way to tableBottomY!
  const actualTableBot = Math.max(y, tableBottomY);
  if (y < actualTableBot) {
    let cx = BX;
    cols.forEach((col, ci) => {
      if (ci > 0) {
        doc.moveTo(cx, y).lineTo(cx, actualTableBot).lineWidth(0.7).strokeColor(borderCol).stroke();
      }
      cx += col.w;
    });
    doc.moveTo(BX, y).lineTo(BX, actualTableBot).lineWidth(0.9).strokeColor(borderCol).stroke();
    doc.moveTo(BX + BW, y).lineTo(BX + BW, actualTableBot).lineWidth(0.9).strokeColor(borderCol).stroke();
  }
  doc.moveTo(BX, actualTableBot).lineTo(BX + BW, actualTableBot).lineWidth(0.9).strokeColor(borderCol).stroke();

  // BOX 4: BANK / PAYMENT DETAILS (Left) + ROW-DIVIDED TOTALS (Right)
  const sumY = actualTableBot + GAP;
  const sumMidX = BX + BW * 0.5;
  drawBox(BX, sumY, BW, sumBoxH, 0.9);
  doc.moveTo(sumMidX, sumY).lineTo(sumMidX, sumY + sumBoxH).lineWidth(0.8).strokeColor(borderCol).stroke();

  // Left: Bank Details
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(ink).text('BANK / PAYMENT DETAILS:', BX + 12, sumY + 13);
  doc.font('Helvetica').fontSize(8.1).fillColor(bodyInk);
  let by = sumY + 29;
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
      doc.text(line, BX + 12, by, { width: sumMidX - BX - 22 });
      by += 13.5;
    });
  } else {
    doc.text('Bank details not configured.', BX + 12, by);
  }

  // Right: 4 Equal Row-Divided Total Rows (Subtotal | Discount | Tax | GRAND TOTAL)
  const tRowH = sumBoxH / 4; // 26
  const totalRows = [
    { label: 'Subtotal', val: formatCurrency(estimation.subtotal), bold: false },
    { label: 'Discount', val: `- ${formatCurrency(estimation.discountTotal)}`, bold: false },
    { label: 'Tax (GST)', val: formatCurrency(estimation.taxTotal), bold: false },
    { label: 'GRAND TOTAL:', val: formatCurrency(estimation.grandTotal), bold: true }
  ];

  totalRows.forEach((tr, ri) => {
    const ry = sumY + ri * tRowH;
    if (tr.bold) {
      doc.rect(sumMidX + 0.5, ry + 0.5, BW / 2 - 1, tRowH - 1).fill(grandFill);
    }
    if (ri > 0) {
      doc.moveTo(sumMidX, ry).lineTo(BX + BW, ry).lineWidth(0.7).strokeColor('#cbd5e1').stroke();
    }
    doc.font(tr.bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(tr.bold ? 9.5 : 8.5)
      .fillColor(ink)
      .text(tr.label, sumMidX + 12, ry + 8.5, { width: 95, align: 'left' })
      .text(tr.val, sumMidX + 110, ry + 8.5, { width: BW / 2 - 122, align: 'right' });
  });

  // BOX 5: STANDALONE 2-COLUMN SIGNATURE BOX
  const sigY = sumY + sumBoxH + GAP;
  const sigMidX = BX + BW / 2;
  drawBox(BX, sigY, BW, sigBoxH, 0.9);
  doc.moveTo(sigMidX, sigY).lineTo(sigMidX, sigY + sigBoxH).lineWidth(0.8).strokeColor(borderCol).stroke();

  doc.font('Helvetica').fontSize(8.2).fillColor(bodyInk)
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
