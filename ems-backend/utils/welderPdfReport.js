import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HEADER_IMG_PATH = path.join(__dirname, '..', 'assets', 'letterhead-header.jpg');
const FOOTER_IMG_PATH = path.join(__dirname, '..', 'assets', 'letterhead-footer.jpg');

// Exact proportional heights for A4 Landscape width (841.89 pt) from 1536x175 and 1536x94 strips
const A4L_W = 841.89;
const A4L_H = 595.28;
const HEADER_H = (175 / 1536) * A4L_W; // ~95.9 pt
const FOOTER_H = (94 / 1536) * A4L_W;  // ~51.5 pt

const fmtRs = (v) => {
  const n = Math.round(Number(v || 0));
  return `Rs. ${n.toLocaleString('en-IN')}`;
};

const fmtDate = (iso) => {
  if (!iso) return '-';
  const parts = String(iso).split('-').map(Number);
  if (parts.length !== 3) return String(iso);
  const dt = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const fmtDur = (mins) => {
  const m = Math.max(0, Math.round(Number(mins || 0)));
  if (!m) return '-';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
};

// Unified brand palette matching the uploaded SM Groups & Sri Tech green letterhead
const C = {
  ink: '#000000',
  dark: '#111827',
  brandGreen: '#0D5E2A',   // Matches letterhead header & footer green (ONLY on top header cells)
  brandGreenSub: '#14532D',
  border: '#6B7280',
  grid: '#9CA3AF',
  lightBg: '#F3F4F6',
  rowTint: '#F9FAFB',
  white: '#FFFFFF'
};

/**
 * Streams a crisp A4 Landscape PDF using the exact SM Groups & Sri Tech letterhead header/footer strips.
 */
export function streamWelderPayoutPDF(res, data) {
  const {
    title = 'WELDERS PAYOUT REPORT',
    reportTypeLabel = 'Statement',
    fromDate,
    toDate,
    summaryRows = [],
    totals = {},
    attendanceDetails = [],
    advances = [],
    filename = 'welders-payout-report.pdf'
  } = data;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    bufferPages: true,
    info: {
      Title: title,
      Author: 'The SM Groups & The Sri Tech'
    }
  });

  doc.pipe(res);

  const marginX = 30;
  const pageWidth = A4L_W - marginX * 2; // ~781.89 pt
  const startX = marginX;
  const footerTopY = A4L_H - FOOTER_H;
  const maxY = footerTopY - 20; // leaves room for Page X of Y above footer bar

  const drawHeaderStrip = () => {
    if (fs.existsSync(HEADER_IMG_PATH)) {
      doc.image(HEADER_IMG_PATH, 0, 0, { width: A4L_W, height: HEADER_H });
    }
    return HEADER_H + 8;
  };

  let y = drawHeaderStrip();

  const generatedStr = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  // Statement metadata bar
  doc.rect(startX, y, pageWidth, 21).fillAndStroke(C.lightBg, C.border);
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(C.ink)
    .text('Statement Period: ', startX + 10, y + 6.5, { continued: true })
    .font('Helvetica')
    .text(`${fmtDate(fromDate)} to ${fmtDate(toDate)}`, { continued: true })
    .font('Helvetica-Bold')
    .text('      |      Type: ', { continued: true })
    .font('Helvetica')
    .text(reportTypeLabel, { continued: true })
    .font('Helvetica-Bold')
    .text('      |      Generated: ', { continued: true })
    .font('Helvetica')
    .text(`${generatedStr} IST`);

  y += 28;

  // Compact connected summary strip (color ONLY on top header cells)
  const summaryCells = [
    { label: 'ACTIVE WELDERS', value: String(totals.activeWelders || 0) },
    { label: 'TOTAL DAYS WORKED', value: String(Number(totals.totalDaysWorked || 0)) },
    { label: 'GROSS EARNED (INCL. OT)', value: fmtRs(totals.grossEarned) },
    { label: 'TOTAL ADVANCES', value: fmtRs(totals.totalAdvances) },
    { label: 'NET PAYABLE', value: fmtRs(totals.netPayable) }
  ];
  const cellW = pageWidth / summaryCells.length;
  const labelH = 18;
  const valH = 25;

  doc.rect(startX, y, pageWidth, labelH).fillAndStroke(C.brandGreen, C.brandGreen);
  summaryCells.forEach((sc, i) => {
    const cx = startX + i * cellW;
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(C.white)
      .text(sc.label, cx + 4, y + 5.5, { width: cellW - 8, align: 'center', lineBreak: false });
    if (i > 0) {
      doc.moveTo(cx, y).lineTo(cx, y + labelH).lineWidth(0.5).strokeColor(C.white).stroke();
    }
  });
  y += labelH;

  doc.rect(startX, y, pageWidth, valH).fillAndStroke(C.white, C.border);
  summaryCells.forEach((sc, i) => {
    const cx = startX + i * cellW;
    doc
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .fillColor(C.ink)
      .text(sc.value, cx + 4, y + 6, { width: cellW - 8, align: 'center', lineBreak: false });
    if (i > 0) {
      doc.moveTo(cx, y).lineTo(cx, y + valH).lineWidth(0.6).strokeColor(C.border).stroke();
    }
  });
  y += valH + 15;

  // Table drawer: color ONLY on top header row, pure crisp black in all body/total cells
  const drawTable = (sectionTitle, columns, rows, totalRow = null, headerBg = C.brandGreen) => {
    const ensureSpace = (needed) => {
      if (y + needed > maxY) {
        doc.addPage();
        y = drawHeaderStrip();
        drawTableHeader();
      }
    };

    const drawTableHeader = () => {
      const h = 21;
      doc.rect(startX, y, pageWidth, h).fillAndStroke(headerBg, headerBg);
      let cx = startX;
      columns.forEach((col, i) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.4)
          .fillColor(C.white)
          .text(col.label, cx + 5, y + 6.5, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false
          });
        if (i > 0) {
          doc.moveTo(cx, y).lineTo(cx, y + h).lineWidth(0.4).strokeColor('#D1FAE5').stroke();
        }
        cx += col.width;
      });
      y += h;
    };

    if (y + 52 > maxY) {
      doc.addPage();
      y = drawHeaderStrip();
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(9.2)
      .fillColor(C.brandGreen)
      .text(sectionTitle, startX, y);
    y += 13;
    doc.moveTo(startX, y).lineTo(startX + pageWidth, y).lineWidth(0.9).strokeColor(C.brandGreen).stroke();
    y += 4;

    drawTableHeader();

    if (rows.length === 0) {
      doc.rect(startX, y, pageWidth, 21).fillAndStroke(C.white, C.grid);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(C.ink)
        .text('No records found for this period.', startX + 8, y + 6.5, { width: pageWidth - 16, align: 'center' });
      y += 26;
      return;
    }

    rows.forEach((row, rIdx) => {
      const rowH = 19;
      ensureSpace(rowH);
      const bg = rIdx % 2 === 1 ? C.rowTint : C.white;
      doc.rect(startX, y, pageWidth, rowH).fillAndStroke(bg, C.grid);
      let cx = startX;
      columns.forEach((col, i) => {
        const val = String(row[col.key] ?? '');
        doc
          .font(col.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(7.9)
          .fillColor(C.ink)
          .text(val, cx + 5, y + 5.6, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false,
            ellipsis: true
          });
        if (i > 0) {
          doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.5).strokeColor(C.grid).stroke();
        }
        cx += col.width;
      });
      y += rowH;
    });

    if (totalRow) {
      const th = 21;
      if (y + th > maxY) {
        doc.addPage();
        y = drawHeaderStrip();
      }
      doc.rect(startX, y, pageWidth, th).fillAndStroke(C.lightBg, C.ink);
      let cx = startX;
      columns.forEach((col, i) => {
        const val = String(totalRow[col.key] ?? '');
        doc
          .font('Helvetica-Bold')
          .fontSize(8.1)
          .fillColor(C.ink)
          .text(val, cx + 5, y + 6.5, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false
          });
        if (i > 0) {
          doc.moveTo(cx, y).lineTo(cx, y + th).lineWidth(0.5).strokeColor(C.border).stroke();
        }
        cx += col.width;
      });
      y += th;
    }

    y += 14;
  };

  // 1. Welder-wise Payout Summary (total = 781pt)
  const summaryCols = [
    { key: 'sno', label: 'S.NO', width: 32, align: 'center' },
    { key: 'name', label: 'WELDER NAME', width: 138, bold: true },
    { key: 'phone', label: 'PHONE', width: 80 },
    { key: 'present', label: 'P', width: 32, align: 'center', bold: true },
    { key: 'half', label: 'H', width: 32, align: 'center', bold: true },
    { key: 'absent', label: 'A', width: 32, align: 'center', bold: true },
    { key: 'ot', label: 'OT HRS', width: 50, align: 'right' },
    { key: 'earned', label: 'EARNED', width: 82, align: 'right', bold: true },
    { key: 'advance', label: 'ADVANCE', width: 82, align: 'right' },
    { key: 'net', label: 'NET PAYABLE', width: 84, align: 'right', bold: true },
    { key: 'extraAdv', label: 'EXTRA ADV', width: 72, align: 'right' },
    { key: 'status', label: 'STATUS', width: 65, align: 'center', bold: true }
  ];

  const sumTableRows = summaryRows.map((r, i) => ({
    sno: i + 1,
    name: r.welder.name,
    phone: r.welder.phone || '-',
    present: r.presentCount,
    half: r.halfDayCount,
    absent: r.absentCount,
    ot: r.totalExtraHours > 0 ? String(r.totalExtraHours) : '-',
    earned: fmtRs(r.grossEarned),
    advance: fmtRs(r.totalAdvances),
    net: fmtRs(r.netPayable),
    extraAdv: r.carryForward > 0 ? fmtRs(r.carryForward) : '-',
    status: !r.hasActivity ? '-' : r.isPaid ? 'PAID' : 'PENDING'
  }));

  const sumTotalRow = {
    sno: '',
    name: `TOTAL (${totals.activeWelders || 0} Welders)`,
    phone: '',
    present: totals.totalPresent || 0,
    half: totals.totalHalf || 0,
    absent: totals.totalAbsent || 0,
    ot: totals.totalExtraHours > 0 ? String(totals.totalExtraHours) : '-',
    earned: fmtRs(totals.grossEarned),
    advance: fmtRs(totals.totalAdvances),
    net: fmtRs(totals.netPayable),
    extraAdv: totals.carryForward > 0 ? fmtRs(totals.carryForward) : '-',
    status: ''
  };

  drawTable('1. WELDER-WISE PAYOUT SUMMARY', summaryCols, sumTableRows, sumTotalRow, C.brandGreen);

  // 2. Attendance Detail Log
  if (attendanceDetails.length > 0 && attendanceDetails.length <= 400) {
    const attCols = [
      { key: 'sno', label: 'S.NO', width: 32, align: 'center' },
      { key: 'date', label: 'DATE', width: 82 },
      { key: 'name', label: 'WELDER NAME', width: 142, bold: true },
      { key: 'status', label: 'STATUS', width: 66, align: 'center', bold: true },
      { key: 'hours', label: 'WORK HRS', width: 62, align: 'center' },
      { key: 'wage', label: 'WAGE', width: 76, align: 'right' },
      { key: 'ot', label: 'OT / EXTRA', width: 92, align: 'right' },
      { key: 'note', label: 'NOTE / OT REMARK', width: 164 },
      { key: 'paid', label: 'PAID', width: 65, align: 'center', bold: true }
    ];

    const attTableRows = attendanceDetails.map((a, i) => ({
      sno: i + 1,
      date: fmtDate(a.date),
      name: a.welderName,
      status: a.status,
      hours: fmtDur(a.workingMinutes),
      wage: fmtRs(a.dailyAmount),
      ot: a.extraHours > 0 || a.extraAmount > 0 ? `${a.extraHours || 0}h / ${fmtRs(a.extraAmount)}` : '-',
      note: [a.extraRemark, a.notes].filter(Boolean).join(' | ') || '-',
      paid: a.isPaid ? (a.paymentMode ? `YES (${a.paymentMode})` : 'YES') : 'NO'
    }));

    drawTable(`2. ATTENDANCE DETAIL LOG (${attendanceDetails.length} Entries)`, attCols, attTableRows, null, C.brandGreenSub);
  }

  // 3. Advance Breakup
  const advCols = [
    { key: 'sno', label: 'S.NO', width: 32, align: 'center' },
    { key: 'date', label: 'DATE', width: 86 },
    { key: 'name', label: 'WELDER NAME', width: 156, bold: true },
    { key: 'mode', label: 'MODE', width: 72, align: 'center' },
    { key: 'note', label: 'NOTE / REMARK', width: 263 },
    { key: 'amount', label: 'AMOUNT', width: 92, align: 'right', bold: true },
    { key: 'status', label: 'STATUS', width: 80, align: 'center', bold: true }
  ];

  const advTableRows = advances.map((a, i) => ({
    sno: i + 1,
    date: fmtDate(a.date),
    name: a.welderName,
    mode: a.paymentMode || 'Cash',
    note: a.notes || '-',
    amount: fmtRs(a.amount),
    status: a.isDeducted ? 'SETTLED' : 'PENDING'
  }));

  const advTotalRow =
    advances.length > 0
      ? {
          sno: '',
          date: '',
          name: `TOTAL (${advances.length} Entries)`,
          mode: '',
          note: '',
          amount: fmtRs(advances.reduce((s, a) => s + Number(a.amount || 0), 0)),
          status: ''
        }
      : null;

  drawTable(`3. ADVANCE BREAKUP (${advances.length} Entries)`, advCols, advTableRows, advTotalRow, C.brandGreenSub);

  // Signatures block positioned cleanly above footer bar
  if (y + 52 > maxY) {
    doc.addPage();
    y = drawHeaderStrip();
  }
  const sigY = Math.max(y + 26, maxY - 22);
  const sigLabels = ['Prepared By', 'Verified By (Accounts)', 'Approved By (Director)'];
  const gap = 46;
  const sigW = (pageWidth - gap * 2) / 3;
  sigLabels.forEach((lbl, i) => {
    const sx = startX + i * (sigW + gap);
    doc.moveTo(sx, sigY).lineTo(sx + sigW, sigY).lineWidth(0.9).strokeColor(C.ink).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .fillColor(C.ink)
      .text(lbl, sx, sigY + 4, { width: sigW, align: 'center' });
  });

  // Stamp exact Footer Image Strip + Page Numbers on every page
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    if (fs.existsSync(FOOTER_IMG_PATH)) {
      doc.image(FOOTER_IMG_PATH, 0, footerTopY, { width: A4L_W, height: FOOTER_H });
    }
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor(C.dark)
      .text(
        'P = Present   H = Half Day   A = Absent   OT = Overtime',
        startX,
        footerTopY - 12,
        { width: 300, align: 'left', lineBreak: false }
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(C.dark)
      .text(`Page ${i + 1} of ${range.count}`, startX + pageWidth - 90, footerTopY - 12, {
        width: 90,
        align: 'right',
        lineBreak: false
      });
  }

  doc.end();
}
