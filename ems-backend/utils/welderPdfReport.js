import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SM_LOGO_PATH = path.join(__dirname, '..', 'assets', 'sm-groups-report-logo.jpg');
const SRI_LOGO_PATH = path.join(__dirname, '..', 'assets', 'sri-tech-report-logo.jpg');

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

const COLORS = {
  black: '#111827',
  dark: '#1F2937',
  muted: '#4B5563',
  lightText: '#6B7280',
  border: '#9CA3AF',
  softBorder: '#D1D5DB',
  headerBg: '#F3F4F6',
  altRow: '#FAFAFA',
  white: '#FFFFFF'
};

/**
 * Streams a clean, classic monochrome corporate PDF payout report to an Express response.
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
    margins: { top: 32, bottom: 36, left: 32, right: 32 },
    bufferPages: true,
    info: {
      Title: title,
      Author: 'The SM Groups & The Sri Tech'
    }
  });

  doc.pipe(res);

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right; // ~777pt
  const startX = doc.page.margins.left;
  const maxY = doc.page.height - doc.page.margins.bottom - 20;

  const drawLetterhead = () => {
    const topY = 26;
    if (fs.existsSync(SM_LOGO_PATH)) {
      doc.image(SM_LOGO_PATH, startX, topY, { fit: [130, 42], valign: 'center' });
    }
    if (fs.existsSync(SRI_LOGO_PATH)) {
      doc.image(SRI_LOGO_PATH, startX + pageWidth - 130, topY, { fit: [130, 42], align: 'right', valign: 'center' });
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(14)
      .fillColor(COLORS.black)
      .text(title, startX + 140, topY + 6, { width: pageWidth - 280, align: 'center' });

    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(COLORS.muted)
      .text('Attendance, Overtime & Advance Settlement Statement', startX + 140, topY + 25, {
        width: pageWidth - 280,
        align: 'center'
      });

    const lineY = topY + 48;
    doc.moveTo(startX, lineY).lineTo(startX + pageWidth, lineY).lineWidth(1.2).strokeColor(COLORS.black).stroke();
    return lineY + 10;
  };

  let y = drawLetterhead();

  // Meta bar
  const generatedStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  doc
    .rect(startX, y, pageWidth, 22)
    .fillAndStroke(COLORS.headerBg, COLORS.softBorder);

  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(COLORS.black)
    .text(`Period: `, startX + 10, y + 7, { continued: true })
    .font('Helvetica')
    .text(`${fmtDate(fromDate)}  to  ${fmtDate(toDate)}`, { continued: true })
    .font('Helvetica-Bold')
    .text(`     |     Report Type: `, { continued: true })
    .font('Helvetica')
    .text(reportTypeLabel, { continued: true })
    .font('Helvetica-Bold')
    .text(`     |     Generated: `, { continued: true })
    .font('Helvetica')
    .text(generatedStr);

  y += 30;

  // Classic bordered KPI strip (monochrome, no flashy colors)
  const kpis = [
    { label: 'ACTIVE WELDERS', value: String(totals.activeWelders || 0) },
    { label: 'DAYS WORKED', value: String(Number(totals.totalDaysWorked || 0)) },
    { label: 'GROSS EARNED (INCL. OT)', value: fmtRs(totals.grossEarned) },
    { label: 'TOTAL ADVANCES', value: fmtRs(totals.totalAdvances) },
    { label: 'NET PAYABLE', value: fmtRs(totals.netPayable) }
  ];
  const kpiW = pageWidth / kpis.length;
  const kpiH = 40;
  kpis.forEach((k, i) => {
    const x = startX + i * kpiW;
    doc.rect(x, y, kpiW, kpiH).fillAndStroke(COLORS.white, COLORS.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor(COLORS.muted)
      .text(k.label, x + 8, y + 8, { width: kpiW - 16 });
    doc
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .fillColor(COLORS.black)
      .text(k.value, x + 8, y + 20, { width: kpiW - 16 });
  });

  y += kpiH + 16;

  // Generic table helper
  const drawTable = (sectionTitle, columns, rows, totalRow = null) => {
    const ensureSpace = (needed) => {
      if (y + needed > maxY) {
        doc.addPage();
        y = drawLetterhead();
        drawTableHeader();
      }
    };

    const drawTableHeader = () => {
      const h = 22;
      doc.rect(startX, y, pageWidth, h).fillAndStroke(COLORS.headerBg, COLORS.border);
      let cx = startX;
      columns.forEach((col) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor(COLORS.black)
          .text(col.label, cx + 4, y + 7, { width: col.width - 8, align: col.align || 'left', lineBreak: false });
        if (cx > startX) {
          doc.moveTo(cx, y).lineTo(cx, y + h).lineWidth(0.5).strokeColor(COLORS.softBorder).stroke();
        }
        cx += col.width;
      });
      y += h;
    };

    if (y + 52 > maxY) {
      doc.addPage();
      y = drawLetterhead();
    }

    // Section heading with clean left bar
    doc.rect(startX, y, 3, 12).fill(COLORS.black);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(COLORS.black)
      .text(sectionTitle, startX + 8, y + 1);
    y += 18;

    drawTableHeader();

    if (rows.length === 0) {
      doc.rect(startX, y, pageWidth, 22).fillAndStroke(COLORS.white, COLORS.softBorder);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COLORS.lightText)
        .text('No records found for this period.', startX + 8, y + 7, { width: pageWidth - 16, align: 'center' });
      y += 28;
      return;
    }

    rows.forEach((row, rIdx) => {
      const rowH = 19;
      ensureSpace(rowH);
      const bg = rIdx % 2 === 1 ? COLORS.altRow : COLORS.white;
      doc.rect(startX, y, pageWidth, rowH).fillAndStroke(bg, COLORS.softBorder);
      let cx = startX;
      columns.forEach((col) => {
        const val = String(row[col.key] ?? '');
        doc
          .font(col.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(7.8)
          .fillColor(COLORS.dark)
          .text(val, cx + 4, y + 6, { width: col.width - 8, align: col.align || 'left', lineBreak: false, ellipsis: true });
        if (cx > startX) {
          doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.5).strokeColor(COLORS.softBorder).stroke();
        }
        cx += col.width;
      });
      y += rowH;
    });

    if (totalRow) {
      const th = 21;
      if (y + th > maxY) {
        doc.addPage();
        y = drawLetterhead();
      }
      doc.rect(startX, y, pageWidth, th).fillAndStroke(COLORS.headerBg, COLORS.border);
      let cx = startX;
      columns.forEach((col) => {
        const val = String(totalRow[col.key] ?? '');
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(COLORS.black)
          .text(val, cx + 4, y + 6.5, { width: col.width - 8, align: col.align || 'left', lineBreak: false });
        if (cx > startX) {
          doc.moveTo(cx, y).lineTo(cx, y + th).lineWidth(0.5).strokeColor(COLORS.softBorder).stroke();
        }
        cx += col.width;
      });
      y += th;
    }

    y += 14;
  };

  // 1. Welder Summary Table (total width = 777pt)
  const summaryCols = [
    { key: 'sno', label: '#', width: 28, align: 'center' },
    { key: 'name', label: 'WELDER NAME', width: 138, bold: true },
    { key: 'phone', label: 'PHONE', width: 78 },
    { key: 'present', label: 'P', width: 32, align: 'center' },
    { key: 'half', label: 'H', width: 32, align: 'center' },
    { key: 'absent', label: 'A', width: 32, align: 'center' },
    { key: 'ot', label: 'OT (HRS)', width: 52, align: 'right' },
    { key: 'earned', label: 'EARNED', width: 82, align: 'right', bold: true },
    { key: 'advance', label: 'ADVANCE', width: 82, align: 'right' },
    { key: 'net', label: 'NET PAYABLE', width: 84, align: 'right', bold: true },
    { key: 'extraAdv', label: 'EXTRA ADV', width: 73, align: 'right' },
    { key: 'status', label: 'STATUS', width: 64, align: 'center' }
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

  drawTable('1. WELDER-WISE PAYOUT SUMMARY', summaryCols, sumTableRows, sumTotalRow);

  // 2. Daily Attendance Breakup Table (compact, monochrome)
  if (attendanceDetails.length > 0 && attendanceDetails.length <= 400) {
    const attCols = [
      { key: 'sno', label: '#', width: 28, align: 'center' },
      { key: 'date', label: 'DATE', width: 82 },
      { key: 'name', label: 'WELDER NAME', width: 145, bold: true },
      { key: 'status', label: 'STATUS', width: 65, align: 'center' },
      { key: 'hours', label: 'WORK HRS', width: 62, align: 'center' },
      { key: 'wage', label: 'WAGE', width: 76, align: 'right' },
      { key: 'ot', label: 'OT / EXTRA', width: 92, align: 'right' },
      { key: 'note', label: 'NOTE / OT REMARK', width: 162 },
      { key: 'paid', label: 'PAID', width: 65, align: 'center' }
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

    drawTable(`2. ATTENDANCE DETAIL LOG (${attendanceDetails.length} Entries)`, attCols, attTableRows);
  }

  // 3. Advance Breakup Table
  const advCols = [
    { key: 'sno', label: '#', width: 28, align: 'center' },
    { key: 'date', label: 'DATE', width: 85 },
    { key: 'name', label: 'WELDER NAME', width: 155, bold: true },
    { key: 'mode', label: 'MODE', width: 70, align: 'center' },
    { key: 'note', label: 'NOTE / REMARK', width: 267 },
    { key: 'amount', label: 'AMOUNT', width: 92, align: 'right', bold: true },
    { key: 'status', label: 'STATUS', width: 80, align: 'center' }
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

  const advTotalRow = advances.length > 0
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

  drawTable(`3. ADVANCE BREAKUP (${advances.length} Entries)`, advCols, advTableRows, advTotalRow);

  // Signature Row
  if (y + 58 > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
    y = drawLetterhead();
  }
  const sigY = Math.max(y + 26, doc.page.height - doc.page.margins.bottom - 52);
  const sigLabels = ['Prepared By', 'Verified By (Accounts)', 'Approved By (Director)'];
  const gap = 46;
  const sigW = (pageWidth - gap * 2) / 3;
  sigLabels.forEach((lbl, i) => {
    const sx = startX + i * (sigW + gap);
    doc.moveTo(sx, sigY).lineTo(sx + sigW, sigY).lineWidth(0.8).strokeColor(COLORS.dark).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(COLORS.dark)
      .text(lbl, sx, sigY + 5, { width: sigW, align: 'center' });
  });

  // Page numbers on every page
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const footY = doc.page.height - 24;
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(COLORS.lightText)
      .text('The SM Groups & The Sri Tech (Civil & Mechanical)  |  P = Present, H = Half Day, A = Absent, OT = Overtime', startX, footY, {
        width: pageWidth - 100,
        align: 'left',
        lineBreak: false
      });
    doc.text(`Page ${i + 1} of ${range.count}`, startX + pageWidth - 90, footY, {
      width: 90,
      align: 'right',
      lineBreak: false
    });
  }

  doc.end();
}
