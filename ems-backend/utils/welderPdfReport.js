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

// Restrained 3-color executive corporate palette (Navy + Brand Crimson + Forest Green)
const C = {
  navy: '#1E293B',       // Primary: Headers, titles, primary borders
  navySoft: '#334155',   // Secondary table headers
  red: '#B91C1C',        // Brand accent 1: Thin rule, Pending / Absent / Extra Adv
  green: '#15803D',      // Brand accent 2: Net Payable / Paid / Present / Settled
  text: '#0F172A',
  muted: '#475569',
  subtle: '#64748B',
  border: '#CBD5E1',
  borderDark: '#94A3B8',
  rowAlt: '#F8FAFC',
  surface: '#F1F5F9',
  white: '#FFFFFF',
  greenTint: '#F0FDF4',
  redTint: '#FEF2F2'
};

/**
 * Streams a refined executive 3-color corporate PDF payout report to an Express response.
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
    margins: { top: 28, bottom: 34, left: 30, right: 30 },
    bufferPages: true,
    info: {
      Title: title,
      Author: 'The SM Groups & The Sri Tech'
    }
  });

  doc.pipe(res);

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right; // ~781.89pt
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
      .text(title, startX + 148, topY + 7, { width: pageWidth - 296, align: 'center' });

    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(C.muted)
      .text('Attendance, Overtime & Advance Settlement Statement', startX + 148, topY + 27, {
        width: pageWidth - 296,
        align: 'center'
      });

    // Clean dual-line brand rule (Navy + Crimson + Green segments)
    const lineY = topY + 50;
    const third = pageWidth / 3;
    doc.rect(startX, lineY, third, 2.5).fill(C.red);
    doc.rect(startX + third, lineY, third, 2.5).fill(C.navy);
    doc.rect(startX + third * 2, lineY, third, 2.5).fill(C.green);

    return lineY + 11;
  };

  let y = drawLetterhead();

  // Generated timestamp in IST (Asia/Kolkata)
  const generatedStr = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  // Meta strip
  doc.rect(startX, y, pageWidth, 23).fillAndStroke(C.surface, C.border);
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(C.navy)
    .text('Period: ', startX + 11, y + 7.5, { continued: true })
    .font('Helvetica')
    .fillColor(C.text)
    .text(`${fmtDate(fromDate)}  to  ${fmtDate(toDate)}`, { continued: true })
    .font('Helvetica-Bold')
    .fillColor(C.navy)
    .text('     |     Report Type: ', { continued: true })
    .font('Helvetica')
    .fillColor(C.text)
    .text(reportTypeLabel, { continued: true })
    .font('Helvetica-Bold')
    .fillColor(C.navy)
    .text('     |     Generated: ', { continued: true })
    .font('Helvetica')
    .fillColor(C.text)
    .text(`${generatedStr} IST`);

  y += 32;

  // Clean KPI cards with subtle top accent stripe (no heavy rainbow fills)
  const kpis = [
    { label: 'ACTIVE WELDERS', value: String(totals.activeWelders || 0), accent: C.navy, bg: C.white, valColor: C.text },
    { label: 'DAYS WORKED', value: String(Number(totals.totalDaysWorked || 0)), accent: C.navy, bg: C.white, valColor: C.text },
    { label: 'GROSS EARNED (INCL. OT)', value: fmtRs(totals.grossEarned), accent: C.navy, bg: C.white, valColor: C.text },
    { label: 'TOTAL ADVANCES', value: fmtRs(totals.totalAdvances), accent: C.red, bg: C.redTint, valColor: C.red },
    { label: 'NET PAYABLE', value: fmtRs(totals.netPayable), accent: C.green, bg: C.greenTint, valColor: C.green }
  ];
  const kpiGap = 8;
  const kpiW = (pageWidth - kpiGap * (kpis.length - 1)) / kpis.length;
  const kpiH = 44;

  kpis.forEach((k, i) => {
    const x = startX + i * (kpiW + kpiGap);
    doc.rect(x, y, kpiW, kpiH).fillAndStroke(k.bg, C.border);
    doc.rect(x, y, kpiW, 3).fill(k.accent);
    doc
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .fillColor(C.muted)
      .text(k.label, x + 9, y + 10, { width: kpiW - 18 });
    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(k.valColor)
      .text(k.value, x + 9, y + 22, { width: kpiW - 18 });
  });

  y += kpiH + 17;

  // Table drawing helper
  const drawTable = (sectionNum, sectionTitle, columns, rows, totalRow = null, headerColor = C.navy) => {
    const ensureSpace = (needed) => {
      if (y + needed > maxY) {
        doc.addPage();
        y = drawLetterhead();
        drawTableHeader();
      }
    };

    const drawTableHeader = () => {
      const h = 23;
      doc.rect(startX, y, pageWidth, h).fillAndStroke(headerColor, headerColor);
      let cx = startX;
      columns.forEach((col) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.4)
          .fillColor(C.white)
          .text(col.label, cx + 5, y + 7.5, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false
          });
        if (cx > startX) {
          doc.moveTo(cx, y + 3).lineTo(cx, y + h - 3).lineWidth(0.4).strokeColor('#64748B').stroke();
        }
        cx += col.width;
      });
      y += h;
    };

    if (y + 58 > maxY) {
      doc.addPage();
      y = drawLetterhead();
    }

    // Section heading
    doc.rect(startX, y, 4, 13).fill(C.red);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(C.navy)
      .text(`${sectionNum}. ${sectionTitle}`, startX + 9, y + 1.5);
    y += 19;

    drawTableHeader();

    if (rows.length === 0) {
      doc.rect(startX, y, pageWidth, 23).fillAndStroke(C.white, C.border);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(C.subtle)
        .text('No records found for this period.', startX + 8, y + 7.5, { width: pageWidth - 16, align: 'center' });
      y += 28;
      return;
    }

    rows.forEach((row, rIdx) => {
      const rowH = 20;
      ensureSpace(rowH);
      const bg = rIdx % 2 === 1 ? C.rowAlt : C.white;
      doc.rect(startX, y, pageWidth, rowH).fillAndStroke(bg, C.border);
      let cx = startX;
      columns.forEach((col) => {
        const val = String(row[col.key] ?? '');
        const textColor = typeof col.colorFn === 'function' ? col.colorFn(val, row) : col.color || C.text;
        doc
          .font(col.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(7.8)
          .fillColor(textColor)
          .text(val, cx + 5, y + 6.2, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false,
            ellipsis: true
          });
        if (cx > startX) {
          doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.4).strokeColor(C.border).stroke();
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
      doc.rect(startX, y, pageWidth, th).fillAndStroke(C.surface, C.navy);
      let cx = startX;
      columns.forEach((col) => {
        const val = String(totalRow[col.key] ?? '');
        const textColor = col.totalColor || C.navy;
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(textColor)
          .text(val, cx + 5, y + 7, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false
          });
        if (cx > startX) {
          doc.moveTo(cx, y).lineTo(cx, y + th).lineWidth(0.4).strokeColor(C.borderDark).stroke();
        }
        cx += col.width;
      });
      y += th;
    }

    y += 15;
  };

  // Scale column widths cleanly to exact pageWidth (~782pt)
  const summaryCols = [
    { key: 'sno', label: '#', width: 28, align: 'center', color: C.subtle },
    { key: 'name', label: 'WELDER NAME', width: 140, bold: true },
    { key: 'phone', label: 'PHONE', width: 80, color: C.muted },
    { key: 'present', label: 'P', width: 32, align: 'center', color: C.green, bold: true },
    { key: 'half', label: 'H', width: 32, align: 'center', bold: true },
    { key: 'absent', label: 'A', width: 32, align: 'center', color: C.red, bold: true },
    { key: 'ot', label: 'OT (HRS)', width: 52, align: 'right' },
    { key: 'earned', label: 'EARNED', width: 82, align: 'right', bold: true },
    { key: 'advance', label: 'ADVANCE', width: 82, align: 'right', color: C.red, totalColor: C.red },
    { key: 'net', label: 'NET PAYABLE', width: 84, align: 'right', bold: true, color: C.green, totalColor: C.green },
    { key: 'extraAdv', label: 'EXTRA ADV', width: 72, align: 'right', colorFn: (v) => (v !== '-' ? C.red : C.subtle), totalColor: C.red },
    {
      key: 'status',
      label: 'STATUS',
      width: 65,
      align: 'center',
      bold: true,
      colorFn: (v) => (v === 'PAID' ? C.green : v === 'PENDING' ? C.red : C.subtle)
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

  drawTable('1', 'WELDER-WISE PAYOUT SUMMARY', summaryCols, sumTableRows, sumTotalRow, C.navy);

  // 2. Daily Attendance Detail Log
  if (attendanceDetails.length > 0 && attendanceDetails.length <= 400) {
    const attCols = [
      { key: 'sno', label: '#', width: 28, align: 'center', color: C.subtle },
      { key: 'date', label: 'DATE', width: 82 },
      { key: 'name', label: 'WELDER NAME', width: 146, bold: true },
      {
        key: 'status',
        label: 'STATUS',
        width: 66,
        align: 'center',
        bold: true,
        colorFn: (v) => (v === 'Present' ? C.green : v === 'Absent' ? C.red : C.navy)
      },
      { key: 'hours', label: 'WORK HRS', width: 62, align: 'center', color: C.muted },
      { key: 'wage', label: 'WAGE', width: 76, align: 'right' },
      { key: 'ot', label: 'OT / EXTRA', width: 92, align: 'right' },
      { key: 'note', label: 'NOTE / OT REMARK', width: 164, color: C.muted },
      {
        key: 'paid',
        label: 'PAID',
        width: 65,
        align: 'center',
        bold: true,
        colorFn: (v) => (v.startsWith('YES') ? C.green : C.red)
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

    drawTable('2', `ATTENDANCE DETAIL LOG (${attendanceDetails.length} Entries)`, attCols, attTableRows, null, C.navySoft);
  }

  // 3. Advance Breakup
  const advCols = [
    { key: 'sno', label: '#', width: 28, align: 'center', color: C.subtle },
    { key: 'date', label: 'DATE', width: 86 },
    { key: 'name', label: 'WELDER NAME', width: 158, bold: true },
    { key: 'mode', label: 'MODE', width: 72, align: 'center', color: C.muted },
    { key: 'note', label: 'NOTE / REMARK', width: 265, color: C.muted },
    { key: 'amount', label: 'AMOUNT', width: 92, align: 'right', bold: true, color: C.red, totalColor: C.red },
    {
      key: 'status',
      label: 'STATUS',
      width: 80,
      align: 'center',
      bold: true,
      colorFn: (v) => (v === 'SETTLED' ? C.green : C.red)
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

  drawTable('3', `ADVANCE BREAKUP (${advances.length} Entries)`, advCols, advTableRows, advTotalRow, C.navySoft);

  // Signatures
  if (y + 56 > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
    y = drawLetterhead();
  }
  const sigY = Math.max(y + 28, doc.page.height - doc.page.margins.bottom - 48);
  const sigLabels = ['Prepared By', 'Verified By (Accounts)', 'Approved By (Director)'];
  const gap = 46;
  const sigW = (pageWidth - gap * 2) / 3;
  sigLabels.forEach((lbl, i) => {
    const sx = startX + i * (sigW + gap);
    doc.moveTo(sx, sigY).lineTo(sx + sigW, sigY).lineWidth(0.9).strokeColor(C.navy).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(8.2)
      .fillColor(C.navy)
      .text(lbl, sx, sigY + 5, { width: sigW, align: 'center' });
  });

  // Footer with page numbers
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const footY = doc.page.height - 22;
    doc.moveTo(startX, footY - 5).lineTo(startX + pageWidth, footY - 5).lineWidth(0.4).strokeColor(C.border).stroke();
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor(C.subtle)
      .text(
        'The SM Groups & The Sri Tech (Civil & Mechanical)  |  P = Present  •  H = Half Day  •  A = Absent  •  OT = Overtime',
        startX,
        footY,
        { width: pageWidth - 100, align: 'left', lineBreak: false }
      );
    doc.text(`Page ${i + 1} of ${range.count}`, startX + pageWidth - 90, footY, {
      width: 90,
      align: 'right',
      lineBreak: false
    });
  }

  doc.end();
}
