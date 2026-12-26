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

// Classic corporate statement palette: crisp dark ink + corporate navy + subtle green/maroon for accounting status
const C = {
  ink: '#000000',
  dark: '#111827',
  navy: '#1B365D',
  navySub: '#2C4A70',
  green: '#166534',
  maroon: '#991B1B',
  border: '#6B7280',
  grid: '#9CA3AF',
  lightBg: '#F3F4F6',
  rowTint: '#F9FAFB',
  white: '#FFFFFF'
};

/**
 * Streams a clean, real-world corporate accounting PDF statement (no decorative AI bars, zero dim text).
 */
export function streamWelderPayoutPDF(res, data) {
  const {
    title = 'WELDERS PAYOUT STATEMENT',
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
    margins: { top: 28, bottom: 36, left: 30, right: 30 },
    bufferPages: true,
    info: {
      Title: title,
      Author: 'The SM Groups & The Sri Tech'
    }
  });

  doc.pipe(res);

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;
  const maxY = doc.page.height - doc.page.margins.bottom - 18;

  const drawLetterhead = () => {
    const topY = 24;
    if (fs.existsSync(SM_LOGO_PATH)) {
      doc.image(SM_LOGO_PATH, startX, topY, { fit: [138, 44], valign: 'center' });
    }
    if (fs.existsSync(SRI_LOGO_PATH)) {
      doc.image(SRI_LOGO_PATH, startX + pageWidth - 138, topY, { fit: [138, 44], align: 'right', valign: 'center' });
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor(C.navy)
      .text(title, startX + 148, topY + 6, { width: pageWidth - 296, align: 'center' });

    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(C.dark)
      .text('THE SM GROUPS  &  THE SRI TECH (CIVIL & MECHANICAL)', startX + 148, topY + 25, {
        width: pageWidth - 296,
        align: 'center'
      });

    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(C.dark)
      .text('Attendance, Overtime & Advance Settlement Statement', startX + 148, topY + 37, {
        width: pageWidth - 296,
        align: 'center'
      });

    // Single solid corporate double-rule
    const lineY = topY + 52;
    doc.moveTo(startX, lineY).lineTo(startX + pageWidth, lineY).lineWidth(1.5).strokeColor(C.navy).stroke();
    doc.moveTo(startX, lineY + 3).lineTo(startX + pageWidth, lineY + 3).lineWidth(0.5).strokeColor(C.navy).stroke();

    return lineY + 12;
  };

  let y = drawLetterhead();

  const generatedStr = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  // Clean document info bar (no dim text)
  doc.rect(startX, y, pageWidth, 22).fillAndStroke(C.lightBg, C.border);
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(C.ink)
    .text('Statement Period: ', startX + 10, y + 7, { continued: true })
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

  y += 30;

  // Compact connected summary table (no floating colored cards, no top stripes)
  const summaryCells = [
    { label: 'Active Welders', value: String(totals.activeWelders || 0), color: C.ink },
    { label: 'Total Days Worked', value: String(Number(totals.totalDaysWorked || 0)), color: C.ink },
    { label: 'Gross Earned (incl. OT)', value: fmtRs(totals.grossEarned), color: C.ink },
    { label: 'Total Advances', value: fmtRs(totals.totalAdvances), color: C.maroon },
    { label: 'Net Payable', value: fmtRs(totals.netPayable), color: C.green }
  ];
  const cellW = pageWidth / summaryCells.length;
  const labelH = 17;
  const valH = 26;

  // Header row
  doc.rect(startX, y, pageWidth, labelH).fillAndStroke(C.navy, C.navy);
  summaryCells.forEach((sc, i) => {
    const cx = startX + i * cellW;
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(C.white)
      .text(sc.label.toUpperCase(), cx + 4, y + 5, { width: cellW - 8, align: 'center', lineBreak: false });
    if (i > 0) {
      doc.moveTo(cx, y).lineTo(cx, y + labelH).lineWidth(0.5).strokeColor(C.white).stroke();
    }
  });
  y += labelH;

  // Value row
  doc.rect(startX, y, pageWidth, valH).fillAndStroke(C.white, C.border);
  summaryCells.forEach((sc, i) => {
    const cx = startX + i * cellW;
    doc
      .font('Helvetica-Bold')
      .fontSize(12.5)
      .fillColor(sc.color)
      .text(sc.value, cx + 4, y + 6.5, { width: cellW - 8, align: 'center', lineBreak: false });
    if (i > 0) {
      doc.moveTo(cx, y).lineTo(cx, y + valH).lineWidth(0.6).strokeColor(C.border).stroke();
    }
  });
  y += valH + 18;

  // Crisp corporate table drawer (plain underline heading — NO left accent stripe)
  const drawTable = (sectionTitle, columns, rows, totalRow = null, headerBg = C.navy) => {
    const ensureSpace = (needed) => {
      if (y + needed > maxY) {
        doc.addPage();
        y = drawLetterhead();
        drawTableHeader();
      }
    };

    const drawTableHeader = () => {
      const h = 22;
      doc.rect(startX, y, pageWidth, h).fillAndStroke(headerBg, headerBg);
      let cx = startX;
      columns.forEach((col, i) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor(C.white)
          .text(col.label, cx + 5, y + 7, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false
          });
        if (i > 0) {
          doc.moveTo(cx, y).lineTo(cx, y + h).lineWidth(0.4).strokeColor('#94A3B8').stroke();
        }
        cx += col.width;
      });
      y += h;
    };

    if (y + 56 > maxY) {
      doc.addPage();
      y = drawLetterhead();
    }

    // Plain bold section title with clean bottom underline (no side bar!)
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(C.navy)
      .text(sectionTitle, startX, y);
    y += 14;
    doc.moveTo(startX, y).lineTo(startX + pageWidth, y).lineWidth(1).strokeColor(C.navy).stroke();
    y += 5;

    drawTableHeader();

    if (rows.length === 0) {
      doc.rect(startX, y, pageWidth, 22).fillAndStroke(C.white, C.grid);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(C.dark)
        .text('No records found for this period.', startX + 8, y + 7, { width: pageWidth - 16, align: 'center' });
      y += 28;
      return;
    }

    rows.forEach((row, rIdx) => {
      const rowH = 20;
      ensureSpace(rowH);
      const bg = rIdx % 2 === 1 ? C.rowTint : C.white;
      doc.rect(startX, y, pageWidth, rowH).fillAndStroke(bg, C.grid);
      let cx = startX;
      columns.forEach((col, i) => {
        const val = String(row[col.key] ?? '');
        const textColor = typeof col.colorFn === 'function' ? col.colorFn(val, row) : col.color || C.ink;
        doc
          .font(col.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8)
          .fillColor(textColor)
          .text(val, cx + 5, y + 6, {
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
      const th = 22;
      if (y + th > maxY) {
        doc.addPage();
        y = drawLetterhead();
      }
      doc.rect(startX, y, pageWidth, th).fillAndStroke(C.lightBg, C.ink);
      let cx = startX;
      columns.forEach((col, i) => {
        const val = String(totalRow[col.key] ?? '');
        doc
          .font('Helvetica-Bold')
          .fontSize(8.2)
          .fillColor(col.totalColor || C.ink)
          .text(val, cx + 5, y + 7, {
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

    y += 16;
  };

  // 1. Welder-wise Payout Summary (total = 781pt)
  const summaryCols = [
    { key: 'sno', label: 'S.NO', width: 32, align: 'center' },
    { key: 'name', label: 'WELDER NAME', width: 138, bold: true },
    { key: 'phone', label: 'PHONE', width: 80 },
    { key: 'present', label: 'P', width: 32, align: 'center', color: C.green, bold: true },
    { key: 'half', label: 'H', width: 32, align: 'center', bold: true },
    { key: 'absent', label: 'A', width: 32, align: 'center', color: C.maroon, bold: true },
    { key: 'ot', label: 'OT HRS', width: 50, align: 'right' },
    { key: 'earned', label: 'EARNED', width: 82, align: 'right', bold: true },
    { key: 'advance', label: 'ADVANCE', width: 82, align: 'right', color: C.maroon, totalColor: C.maroon },
    { key: 'net', label: 'NET PAYABLE', width: 84, align: 'right', bold: true, color: C.green, totalColor: C.green },
    { key: 'extraAdv', label: 'EXTRA ADV', width: 72, align: 'right', colorFn: (v) => (v !== '-' ? C.maroon : C.ink), totalColor: C.maroon },
    {
      key: 'status',
      label: 'STATUS',
      width: 65,
      align: 'center',
      bold: true,
      colorFn: (v) => (v === 'PAID' ? C.green : v === 'PENDING' ? C.maroon : C.ink)
    }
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

  drawTable('1. WELDER-WISE PAYOUT SUMMARY', summaryCols, sumTableRows, sumTotalRow, C.navy);

  // 2. Attendance Detail Log
  if (attendanceDetails.length > 0 && attendanceDetails.length <= 400) {
    const attCols = [
      { key: 'sno', label: 'S.NO', width: 32, align: 'center' },
      { key: 'date', label: 'DATE', width: 82 },
      { key: 'name', label: 'WELDER NAME', width: 142, bold: true },
      {
        key: 'status',
        label: 'STATUS',
        width: 66,
        align: 'center',
        bold: true,
        colorFn: (v) => (v === 'Present' ? C.green : v === 'Absent' ? C.maroon : C.ink)
      },
      { key: 'hours', label: 'WORK HRS', width: 62, align: 'center' },
      { key: 'wage', label: 'WAGE', width: 76, align: 'right' },
      { key: 'ot', label: 'OT / EXTRA', width: 92, align: 'right' },
      { key: 'note', label: 'NOTE / OT REMARK', width: 164 },
      {
        key: 'paid',
        label: 'PAID',
        width: 65,
        align: 'center',
        bold: true,
        colorFn: (v) => (v.startsWith('YES') ? C.green : C.maroon)
      }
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

    drawTable(`2. ATTENDANCE DETAIL LOG (${attendanceDetails.length} Entries)`, attCols, attTableRows, null, C.navySub);
  }

  // 3. Advance Breakup
  const advCols = [
    { key: 'sno', label: 'S.NO', width: 32, align: 'center' },
    { key: 'date', label: 'DATE', width: 86 },
    { key: 'name', label: 'WELDER NAME', width: 156, bold: true },
    { key: 'mode', label: 'MODE', width: 72, align: 'center' },
    { key: 'note', label: 'NOTE / REMARK', width: 263 },
    { key: 'amount', label: 'AMOUNT', width: 92, align: 'right', bold: true, color: C.maroon, totalColor: C.maroon },
    {
      key: 'status',
      label: 'STATUS',
      width: 80,
      align: 'center',
      bold: true,
      colorFn: (v) => (v === 'SETTLED' ? C.green : C.maroon)
    }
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

  drawTable(`3. ADVANCE BREAKUP (${advances.length} Entries)`, advCols, advTableRows, advTotalRow, C.navySub);

  // Signatures
  if (y + 56 > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
    y = drawLetterhead();
  }
  const sigY = Math.max(y + 30, doc.page.height - doc.page.margins.bottom - 48);
  const sigLabels = ['Prepared By', 'Verified By (Accounts)', 'Approved By (Director)'];
  const gap = 46;
  const sigW = (pageWidth - gap * 2) / 3;
  sigLabels.forEach((lbl, i) => {
    const sx = startX + i * (sigW + gap);
    doc.moveTo(sx, sigY).lineTo(sx + sigW, sigY).lineWidth(0.9).strokeColor(C.ink).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor(C.ink)
      .text(lbl, sx, sigY + 5, { width: sigW, align: 'center' });
  });

  // Footer (crisp dark text, no dim grey)
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const footY = doc.page.height - 23;
    doc.moveTo(startX, footY - 5).lineTo(startX + pageWidth, footY - 5).lineWidth(0.5).strokeColor(C.border).stroke();
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(C.dark)
      .text(
        'The SM Groups & The Sri Tech (Civil & Mechanical)  |  P = Present   H = Half Day   A = Absent   OT = Overtime',
        startX,
        footY,
        { width: pageWidth - 100, align: 'left', lineBreak: false }
      );
    doc.font('Helvetica-Bold').text(`Page ${i + 1} of ${range.count}`, startX + pageWidth - 90, footY, {
      width: 90,
      align: 'right',
      lineBreak: false
    });
  }

  doc.end();
}
