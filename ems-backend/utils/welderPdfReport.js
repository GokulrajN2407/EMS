import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HEADER_BG_PATH = path.join(__dirname, '..', 'assets', 'letterhead-header-bg.png');
const SM_LOGO_HQ_PATH = path.join(__dirname, '..', 'assets', 'sm-logo-hq.png');
const SRI_LOGO_HQ_PATH = path.join(__dirname, '..', 'assets', 'sri-logo-hq.png');

// Exact proportional heights for A4 Landscape width (841.89 pt)
const A4L_W = 841.89;
const A4L_H = 595.28;
const HEADER_H = (175 / 1536) * A4L_W; // ~95.9 pt
const FOOTER_H = 34;                   // sleek vector footer bar height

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

const C = {
  ink: '#000000',
  dark: '#111827',
  brandGreen: '#0D5E2A',
  brandGreenSub: '#14532D',
  border: '#6B7280',
  grid: '#9CA3AF',
  lightBg: '#F3F4F6',
  rowTint: '#F9FAFB',
  white: '#FFFFFF'
};

/**
 * Streams a razor-sharp A4 Landscape PDF using:
 * - Clean letterhead header/footer strips (no "computer generated" footer text)
 * - Vector-crisp dynamic title
 * - Exact high-res SM Groups & Sri Tech logos at EQUAL visual size
 * - Center-aligned tables with color ONLY on top header cells
 */
export function streamWelderPayoutPDF(res, data) {
  const {
    title = 'WELDERS PAYOUT REPORT',
    reportTypeLabel = 'Statement',
    fromDate,
    toDate,
    summaryRows = [],
    totals = {},
    monthlyBreakdown = [],
    attendanceDetails = [],
    advances = [],
    bigAdvances = [],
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
  const maxY = footerTopY - 22;

  const drawHeaderStrip = () => {
    if (fs.existsSync(HEADER_BG_PATH)) {
      doc.image(HEADER_BG_PATH, 0, 0, { width: A4L_W, height: HEADER_H });
    }

    // Symmetrical high-res EQUAL-SIZE logos inside left & right white slots
    // SM logo slot: x=22..188 (166pt wide), height=44pt
    if (fs.existsSync(SM_LOGO_HQ_PATH)) {
      doc.image(SM_LOGO_HQ_PATH, 22, 16, { fit: [164, 48], align: 'center', valign: 'center' });
    }
    // Sri Tech logo slot: x=566..732 (166pt wide), height=48pt (exact matching visual box!)
    if (fs.existsSync(SRI_LOGO_HQ_PATH)) {
      doc.image(SRI_LOGO_HQ_PATH, 566, 15, { fit: [162, 50], align: 'center', valign: 'center' });
    }

    // Crisp green vertical dividers
    doc.moveTo(198, 12).lineTo(198, 66).lineWidth(1.5).strokeColor(C.brandGreen).stroke();
    doc.moveTo(558, 12).lineTo(558, 66).lineWidth(1.5).strokeColor(C.brandGreen).stroke();

    // Vector-sharp center title block
    const cx = 204;
    const cw = 348;
    doc
      .font('Helvetica-Bold')
      .fontSize(17.5)
      .fillColor(C.brandGreen)
      .text(title, cx, 13, { width: cw, align: 'center', lineBreak: false });

    doc
      .font('Helvetica-Bold')
      .fontSize(8.4)
      .fillColor(C.ink)
      .text('THE SM GROUPS  &  THE SRI TECH (CIVIL & MECHANICAL)', cx, 35, { width: cw, align: 'center', lineBreak: false });

    doc
      .font('Helvetica-Oblique')
      .fontSize(8.1)
      .fillColor(C.dark)
      .text('Attendance, Overtime & Advance Settlement Statement', cx, 49, { width: cw, align: 'center', lineBreak: false });

    // Subtle horizontal accent lines beside subtitle
    doc.moveTo(cx + 8, 53.5).lineTo(cx + 62, 53.5).lineWidth(0.8).strokeColor(C.brandGreen).stroke();
    doc.moveTo(cx + cw - 62, 53.5).lineTo(cx + cw - 8, 53.5).lineWidth(0.8).strokeColor(C.brandGreen).stroke();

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

  // Clean crisp metadata strip (white background, refined hairline border)
  doc.rect(startX, y, pageWidth, 22).fillAndStroke(C.white, '#374151');
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(C.ink)
    .text('Statement Period: ', startX + 12, y + 7, { continued: true })
    .font('Helvetica')
    .text(`${fmtDate(fromDate)} to ${fmtDate(toDate)}`, { continued: true })
    .font('Helvetica-Bold')
    .text('        |        Type: ', { continued: true })
    .font('Helvetica')
    .text(reportTypeLabel, { continued: true })
    .font('Helvetica-Bold')
    .text('        |        Generated: ', { continued: true })
    .font('Helvetica')
    .text(`${generatedStr} IST`);

  y += 30;

  // Compact connected summary strip (color ONLY on top header row)
  const summaryCells = [
    { label: 'ACTIVE WELDERS', value: String(totals.activeWelders || 0) },
    { label: 'DAYS WORKED', value: String(Number(totals.totalDaysWorked || 0)) },
    { label: 'SALARY EARNED (INCL. OT)', value: fmtRs(totals.grossEarned) },
    { label: 'DAILY ADVANCES', value: fmtRs(totals.totalAdvances) },
    { label: 'NET PAYABLE', value: fmtRs(totals.netPayable) },
    { label: 'EXCESS TO ADVANCE', value: fmtRs(totals.carryForward) }
  ];
  const cellW = pageWidth / summaryCells.length;
  const labelH = 19;
  const valH = 27;

  doc.rect(startX, y, pageWidth, labelH).fillAndStroke(C.brandGreen, C.brandGreen);
  summaryCells.forEach((sc, i) => {
    const cx = startX + i * cellW;
    doc
      .font('Helvetica-Bold')
      .fontSize(7.6)
      .fillColor(C.white)
      .text(sc.label, cx + 4, y + 6, { width: cellW - 8, align: 'center', lineBreak: false });
    if (i > 0) {
      doc.moveTo(cx, y).lineTo(cx, y + labelH).lineWidth(0.5).strokeColor('#A7F3D0').stroke();
    }
  });
  y += labelH;

  doc.rect(startX, y, pageWidth, valH).fillAndStroke(C.white, '#374151');
  summaryCells.forEach((sc, i) => {
    const cx = startX + i * cellW;
    doc
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(C.ink)
      .text(sc.value, cx + 4, y + 7, { width: cellW - 8, align: 'center', lineBreak: false });
    if (i > 0) {
      doc.moveTo(cx, y).lineTo(cx, y + valH).lineWidth(0.6).strokeColor('#9CA3AF').stroke();
    }
  });
  y += valH + 18;

  // Table drawer: larger bold BLACK headings, crisp outer border, color ONLY on top header row
  const drawTable = (sectionTitle, columns, rows, totalRow = null, headerBg = C.brandGreen) => {
    const rowH = 20.5;
    const headerH = 23;
    const titleH = 20;
    const totalH = totalRow ? 22.5 : 0;

    const ensureSpace = (needed) => {
      if (y + needed > maxY) {
        doc.addPage();
        y = drawHeaderStrip();
        drawTableHeader();
      }
    };

    const drawTableHeader = () => {
      doc.rect(startX, y, pageWidth, headerH).fillAndStroke(headerBg, headerBg);
      let cx = startX;
      columns.forEach((col, i) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.6)
          .fillColor(C.white)
          .text(col.label, cx + 3, y + 7.5, {
            width: col.width - 6,
            align: 'center',
            lineBreak: false
          });
        if (i > 0) {
          doc.moveTo(cx, y).lineTo(cx, y + headerH).lineWidth(0.45).strokeColor('#A7F3D0').stroke();
        }
        cx += col.width;
      });
      y += headerH;
    };

    // Prevent orphan/split sections
    const usablePageH = maxY - (HEADER_H + 8);
    const fullSectionH = titleH + headerH + Math.max(1, rows.length) * rowH + totalH;
    const minStartH = titleH + headerH + Math.min(3, Math.max(1, rows.length)) * rowH;

    if ((fullSectionH <= usablePageH && y + fullSectionH > maxY) || y + minStartH > maxY) {
      doc.addPage();
      y = drawHeaderStrip();
    }

    // Big crisp bold BLACK heading (no green line / no side bar)
    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(C.ink)
      .text(sectionTitle, startX, y, { lineBreak: false });
    y += titleH;

    const tableTopY = y;
    drawTableHeader();

    if (rows.length === 0) {
      doc.rect(startX, y, pageWidth, rowH).fillAndStroke(C.white, '#D1D5DB');
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(C.ink)
        .text('No records found for this period.', startX + 8, y + 6.5, { width: pageWidth - 16, align: 'center' });
      y += rowH;
    } else {
      rows.forEach((row, rIdx) => {
        ensureSpace(rowH);
        const bg = rIdx % 2 === 1 ? '#F9FAFB' : C.white;
        doc.rect(startX, y, pageWidth, rowH).fillAndStroke(bg, '#D1D5DB');
        let cx = startX;
        columns.forEach((col, i) => {
          const val = String(row[col.key] ?? '');
          doc
            .font(col.bold ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(8)
            .fillColor(C.ink)
            .text(val, cx + 3, y + 6.2, {
              width: col.width - 6,
              align: 'center',
              lineBreak: false,
              ellipsis: true
            });
          if (i > 0) {
            doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.5).strokeColor('#D1D5DB').stroke();
          }
          cx += col.width;
        });
        y += rowH;
      });
    }

    if (totalRow) {
      if (y + totalH > maxY) {
        doc.addPage();
        y = drawHeaderStrip();
      }
      doc.rect(startX, y, pageWidth, totalH).fillAndStroke('#F3F4F6', '#374151');
      let cx = startX;
      columns.forEach((col, i) => {
        const val = String(totalRow[col.key] ?? '');
        doc
          .font('Helvetica-Bold')
          .fontSize(8.2)
          .fillColor(C.ink)
          .text(val, cx + 3, y + 7.2, {
            width: col.width - 6,
            align: 'center',
            lineBreak: false
          });
        if (i > 0) {
          doc.moveTo(cx, y).lineTo(cx, y + totalH).lineWidth(0.5).strokeColor('#9CA3AF').stroke();
        }
        cx += col.width;
      });
      y += totalH;
    }

    // Crisp outer frame on final bottom edge of section table
    doc.moveTo(startX, y).lineTo(startX + pageWidth, y).lineWidth(0.9).strokeColor('#374151').stroke();
    void tableTopY;

    y += 18;
  };

  // Dynamic section numbering for effortless reading
  let sectionNo = 1;

  // Optional Month-Wise Summary (shown automatically for multi-month / full reports)
  if (monthlyBreakdown.length > 1) {
    const mCols = [
      { key: 'sno', label: 'S.NO', width: 34 },
      { key: 'month', label: 'MONTH', width: 106, bold: true },
      { key: 'welders', label: 'WELDERS', width: 62 },
      { key: 'days', label: 'DAYS', width: 64 },
      { key: 'ot', label: 'OT HRS', width: 60 },
      { key: 'earned', label: 'GROSS EARNED', width: 118, bold: true },
      { key: 'adv', label: 'ADVANCES GIVEN', width: 122, bold: true },
      { key: 'advCount', label: 'ENTRIES', width: 68 },
      { key: 'balance', label: 'NET / EXCESS', width: 147, bold: true }
    ];

    const mRows = monthlyBreakdown.map((m, idx) => ({
      sno: idx + 1,
      month: m.label,
      welders: m.welderCount,
      days: String(Number(m.daysWorked || 0)),
      ot: m.otHours > 0 ? String(m.otHours) : '-',
      earned: fmtRs(m.grossEarned),
      adv: fmtRs(m.totalAdvances),
      advCount: String(m.advCount || 0),
      balance: m.balance >= 0 ? fmtRs(m.balance) : `-${fmtRs(Math.abs(m.balance))}`
    }));

    const mTotalEarned = monthlyBreakdown.reduce((s, m) => s + Number(m.grossEarned || 0), 0);
    const mTotalAdv = monthlyBreakdown.reduce((s, m) => s + Number(m.totalAdvances || 0), 0);
    const mTotalNet = mTotalEarned - mTotalAdv;

    const mTotalRow = {
      sno: '',
      month: `TOTAL (${monthlyBreakdown.length} Months)`,
      welders: '-',
      days: String(monthlyBreakdown.reduce((s, m) => s + Number(m.daysWorked || 0), 0)),
      ot: (() => {
        const t = monthlyBreakdown.reduce((s, m) => s + Number(m.otHours || 0), 0);
        return t > 0 ? String(t) : '-';
      })(),
      earned: fmtRs(mTotalEarned),
      adv: fmtRs(mTotalAdv),
      advCount: String(monthlyBreakdown.reduce((s, m) => s + Number(m.advCount || 0), 0)),
      balance: mTotalNet >= 0 ? fmtRs(mTotalNet) : `-${fmtRs(Math.abs(mTotalNet))}`
    };

    drawTable(`${sectionNo++}. MONTH-WISE SUMMARY`, mCols, mRows, mTotalRow, C.brandGreen);
  }

  // Welder-wise Payout Summary (total = 781pt)
  const summaryCols = [
    { key: 'sno', label: 'S.NO', width: 32 },
    { key: 'name', label: 'WELDER NAME', width: 138, bold: true },
    { key: 'phone', label: 'PHONE', width: 80 },
    { key: 'present', label: 'P', width: 32, bold: true },
    { key: 'half', label: 'H', width: 32, bold: true },
    { key: 'absent', label: 'A', width: 32, bold: true },
    { key: 'ot', label: 'OT HRS', width: 50 },
    { key: 'earned', label: 'EARNED', width: 82, bold: true },
    { key: 'advance', label: 'ADVANCE', width: 82 },
    { key: 'net', label: 'NET PAYABLE', width: 84, bold: true },
    { key: 'extraAdv', label: 'EXTRA ADV', width: 72 },
    { key: 'status', label: 'STATUS', width: 65, bold: true }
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
    phone: '-',
    present: totals.totalPresent || 0,
    half: totals.totalHalf || 0,
    absent: totals.totalAbsent || 0,
    ot: totals.totalExtraHours > 0 ? String(totals.totalExtraHours) : '-',
    earned: fmtRs(totals.grossEarned),
    advance: fmtRs(totals.totalAdvances),
    net: fmtRs(totals.netPayable),
    extraAdv: totals.carryForward > 0 ? fmtRs(totals.carryForward) : '-',
    status: '-'
  };

  drawTable(`${sectionNo++}. WELDER-WISE PAYOUT SUMMARY`, summaryCols, sumTableRows, sumTotalRow, C.brandGreen);

  // 2. Attendance Detail Log
  if (attendanceDetails.length > 0 && attendanceDetails.length <= 400) {
    const attCols = [
      { key: 'sno', label: 'S.NO', width: 32 },
      { key: 'date', label: 'DATE', width: 82 },
      { key: 'name', label: 'WELDER NAME', width: 142, bold: true },
      { key: 'status', label: 'STATUS', width: 66, bold: true },
      { key: 'hours', label: 'WORK HRS', width: 62 },
      { key: 'wage', label: 'WAGE', width: 76 },
      { key: 'ot', label: 'OT / EXTRA', width: 92 },
      { key: 'note', label: 'NOTE / OT REMARK', width: 164 },
      { key: 'paid', label: 'PAID', width: 65, bold: true }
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

    drawTable(`${sectionNo++}. ATTENDANCE DETAIL LOG (${attendanceDetails.length} Entries)`, attCols, attTableRows, null, C.brandGreenSub);
  }

  // 3. Advance Breakup
  const advCols = [
    { key: 'sno', label: 'S.NO', width: 32 },
    { key: 'date', label: 'DATE', width: 86 },
    { key: 'name', label: 'WELDER NAME', width: 156, bold: true },
    { key: 'mode', label: 'MODE', width: 72 },
    { key: 'note', label: 'NOTE / REMARK', width: 263 },
    { key: 'amount', label: 'AMOUNT', width: 92, bold: true },
    { key: 'status', label: 'STATUS', width: 80, bold: true }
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
          date: '-',
          name: `TOTAL (${advances.length} Entries)`,
          mode: '-',
          note: '-',
          amount: fmtRs(advances.reduce((s, a) => s + Number(a.amount || 0), 0)),
          status: '-'
        }
      : null;

  drawTable(`${sectionNo++}. DAILY / WEEKLY ADVANCES (${advances.length} Entries)`, advCols, advTableRows, advTotalRow, C.brandGreenSub);

  // Separate Big Advance / Opening Balance Ledger (never double-counted in weekly deductions)
  if (bigAdvances.length > 0) {
    const bigAdvRows = bigAdvances.map((a, i) => ({
      sno: i + 1,
      date: fmtDate(a.date),
      name: a.welderName,
      mode: a.paymentMode || 'Cash',
      note: a.notes || '-',
      amount: fmtRs(a.amount),
      status: a.isDeducted ? 'SETTLED' : 'OUTSTANDING'
    }));
    const bigAdvTotalRow = {
      sno: '',
      date: '-',
      name: `TOTAL (${bigAdvances.length} Entries)`,
      mode: '-',
      note: 'Separate from weekly deductions',
      amount: fmtRs(bigAdvances.reduce((s, a) => s + Number(a.amount || 0), 0)),
      status: '-'
    };
    drawTable(
      `${sectionNo++}. BIG ADVANCE / OPENING BALANCE LEDGER (${bigAdvances.length} Entries)`,
      advCols,
      bigAdvRows,
      bigAdvTotalRow,
      C.brandGreen
    );
  }

  // Signatures block positioned cleanly above footer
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

  // Draw 100% razor-sharp VECTOR footer bar + Page Numbers on every page
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);

    const barTop = A4L_H - FOOTER_H;
    const barBot = A4L_H;
    const diagLeft = A4L_W - 235;
    const diagGap = 24;

    // Pale-green full base strip
    doc.rect(0, barTop, A4L_W, FOOTER_H).fill('#E8F2EA');
    // Subtle crisp top hairline on pale-green strip
    doc.moveTo(0, barTop).lineTo(A4L_W, barTop).lineWidth(0.8).strokeColor('#B7D4BC').stroke();

    // Diagonal light-green accent stripe
    doc
      .polygon(
        [diagLeft - 14, barBot],
        [diagLeft + diagGap - 14, barTop],
        [diagLeft + diagGap - 4, barTop],
        [diagLeft - 4, barBot]
      )
      .fill('#98C8A0');

    // Deep brand green diagonal ribbon (right side)
    doc
      .polygon(
        [diagLeft, barBot],
        [diagLeft + diagGap, barTop],
        [A4L_W, barTop],
        [A4L_W, barBot]
      )
      .fill(C.brandGreen);

    // Razor-sharp vector "Together We Grow" + white accent rule
    doc
      .font('Times-BoldItalic')
      .fontSize(14.5)
      .fillColor('#FFFFFF')
      .text('Together We Grow', diagLeft + 26, barTop + 9.5, {
        width: 145,
        align: 'left',
        lineBreak: false
      });
    doc
      .moveTo(diagLeft + 158, barTop + 17.5)
      .lineTo(A4L_W - 18, barTop + 17.5)
      .lineWidth(1.2)
      .strokeColor('#FFFFFF')
      .stroke();

    // Crisp legend & page number cleanly above footer bar
    doc
      .font('Helvetica')
      .fontSize(7.4)
      .fillColor(C.dark)
      .text('P = Present   H = Half Day   A = Absent   OT = Overtime', startX, barTop - 13, {
        width: 300,
        align: 'left',
        lineBreak: false
      });
    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor(C.dark)
      .text(`Page ${i + 1} of ${range.count}`, startX + pageWidth - 90, barTop - 13, {
        width: 90,
        align: 'right',
        lineBreak: false
      });
  }

  doc.end();
}
