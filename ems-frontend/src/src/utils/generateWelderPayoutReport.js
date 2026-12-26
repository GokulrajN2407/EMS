import smGroupsLogo from '../assets/sm-groups-report-logo.jpg';
import sriTechLogo from '../assets/sri-tech-report-logo.jpg';

const esc = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatINR = (v) => `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;

const formatShortDate = (dateStr) => {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const formatDayColDate = (dateStr) => {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short'
  });
};

const formatDuration = (mins) => {
  const m = Math.max(0, Math.round(Number(mins || 0)));
  if (!m) return '';
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
};

const toAbsUrl = (assetUrl) => {
  if (!assetUrl) return '';
  if (assetUrl.startsWith('data:') || assetUrl.startsWith('http://') || assetUrl.startsWith('https://')) {
    return assetUrl;
  }
  return new URL(assetUrl, window.location.origin).href;
};

/**
 * Opens a clean, branded, print-ready A4 Landscape Weekly Payout Report Document
 * featuring both THE SM GROUPS® and THE SRI TECH logos.
 */
export function openWelderPayoutReport(weeklyData, weekCycle = 'sat-fri') {
  if (!weeklyData || !weeklyData.summary?.length) return false;

  const smLogoUrl = toAbsUrl(smGroupsLogo);
  const sriLogoUrl = toAbsUrl(sriTechLogo);

  const cycleLabel =
    weekCycle === 'sat-fri'
      ? 'Saturday – Friday (Sunday Holiday)'
      : weekCycle === 'sun-sat'
      ? 'Sunday – Saturday'
      : 'Monday – Saturday';

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const days = weeklyData.days || [];
  const totals = weeklyData.totals || {};

  // Flatten all advances in this week for the Advance Details section
  const allAdvances = [];
  weeklyData.summary.forEach((item) => {
    (item.advances || []).forEach((adv) => {
      allAdvances.push({
        welderName: item.welder?.name || '—',
        date: adv.date || '',
        amount: Number(adv.amount || 0),
        paymentMode: adv.paymentMode || 'Cash',
        notes: adv.notes || '',
        isDeducted: Boolean(adv.isDeducted)
      });
    });
  });
  allAdvances.sort((a, b) => a.date.localeCompare(b.date));

  const dayHeadersHtml = days
    .map(
      (d) => `
      <th class="day-col ${d.isHoliday ? 'holiday-head' : ''}">
        <div>${esc(d.label.toUpperCase())}</div>
        <div class="sub-date">${esc(formatDayColDate(d.date))}</div>
        ${d.isHoliday ? '<div class="hol-tag">HOLIDAY</div>' : ''}
      </th>`
    )
    .join('');

  const bodyRowsHtml = weeklyData.summary
    .map((item, idx) => {
      const cells = (item.days || [])
        .map((d) => {
          if (d.status) {
            const cls =
              d.status === 'Present' ? 'badge-p' : d.status === 'Half Day' ? 'badge-h' : 'badge-a';
            const short = d.status === 'Present' ? 'P' : d.status === 'Half Day' ? 'H' : 'A';
            const otHtml =
              d.extraHours > 0 || d.extraAmount > 0
                ? `<div class="ot-line">+OT ${d.extraHours > 0 ? `${d.extraHours}h` : ''}${d.extraAmount > 0 ? ` ₹${d.extraAmount}` : ''}</div>`
                : '';
            const hrsHtml = d.workingMinutes > 0 ? `<div class="hrs-line">${esc(formatDuration(d.workingMinutes))}</div>` : '';
            return `
              <td class="day-cell ${d.isHoliday ? 'holiday-cell' : ''}">
                <span class="status-badge ${cls}">${short}</span>
                <div class="amt-line">₹${Math.round(Number(d.amount || 0))}</div>
                ${otHtml}
                ${hrsHtml}
              </td>`;
          }
          if (d.isHoliday) {
            return `<td class="day-cell holiday-cell"><span class="hol-pill">Holiday</span></td>`;
          }
          return `<td class="day-cell muted">—</td>`;
        })
        .join('');

      const statusHtml = !item.hasActivity
        ? `<span class="pay-none">No Entries</span>`
        : item.isPaid
        ? `<span class="pay-paid">PAID${item.paymentMode ? ` · ${esc(item.paymentMode)}` : ''}</span>${item.paymentRef ? `<div class="ref-line">Ref: ${esc(item.paymentRef)}</div>` : ''}`
        : `<span class="pay-pending">PENDING</span>`;

      return `
        <tr>
          <td class="sno">${idx + 1}</td>
          <td class="welder-col">
            <div class="w-name">${esc(item.welder?.name || '')}</div>
            <div class="w-meta">
              ${item.welder?.phone ? `${esc(item.welder.phone)} &bull; ` : ''}P:${item.presentCount} · H:${item.halfDayCount} · A:${item.absentCount}
            </div>
          </td>
          ${cells}
          <td class="num">${formatINR(item.grossEarned)}${item.totalExtraAmount > 0 ? `<div class="ot-total">incl. OT ${formatINR(item.totalExtraAmount)}</div>` : ''}</td>
          <td class="num adv-text">${formatINR(item.totalAdvances)}</td>
          <td class="num net-cell">
            <div class="net-val">${formatINR(item.netPayable)}</div>
            ${item.carryForward > 0 ? `<div class="extra-adv">Extra Adv: ${formatINR(item.carryForward)}</div>` : ''}
          </td>
          <td class="status-col">${statusHtml}</td>
        </tr>`;
    })
    .join('');

  const advancesSectionHtml =
    allAdvances.length > 0
      ? `
      <div class="section-block">
        <div class="section-title">Weekly Advance Breakup (${allAdvances.length} Entries)</div>
        <table class="adv-table">
          <thead>
            <tr>
              <th style="width:42px;">#</th>
              <th>Welder Name</th>
              <th style="width:110px;">Date</th>
              <th style="width:90px;">Mode</th>
              <th>Note / Remark</th>
              <th style="width:100px;text-align:right;">Amount</th>
              <th style="width:95px;text-align:center;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${allAdvances
              .map(
                (a, i) => `
              <tr>
                <td class="sno">${i + 1}</td>
                <td style="font-weight:600;color:#0f172a;">${esc(a.welderName)}</td>
                <td>${esc(formatShortDate(a.date))}</td>
                <td>${esc(a.paymentMode)}</td>
                <td style="color:#475569;">${esc(a.notes || '—')}</td>
                <td class="num" style="color:#b45309;font-weight:700;">${formatINR(a.amount)}</td>
                <td style="text-align:center;">
                  <span class="${a.isDeducted ? 'pay-paid' : 'pay-pending'}">${a.isDeducted ? 'SETTLED' : 'PENDING'}</span>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Welders Weekly Payout Report (${esc(weeklyData.weekStart)} to ${esc(weeklyData.weekEnd)})</title>
<style>
  @page {
    size: A4 landscape;
    margin: 10mm 10mm 10mm 10mm;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #0f172a;
    background: #eef2f6;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 10;
    background: #0f172a;
    color: #fff;
    padding: 10px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.18);
  }
  .toolbar-title {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.2px;
  }
  .toolbar-actions {
    display: flex;
    gap: 8px;
  }
  .btn {
    border: 0;
    border-radius: 6px;
    padding: 7px 14px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }
  .btn-print { background: #10b981; color: #fff; }
  .btn-print:hover { background: #059669; }
  .btn-close { background: #334155; color: #fff; }
  .btn-close:hover { background: #475569; }

  .page {
    max-width: 1120px;
    margin: 18px auto;
    background: #fff;
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 20px 24px 22px;
    box-shadow: 0 4px 18px rgba(15,23,42,0.08);
  }

  /* Branded Letterhead */
  .letterhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 12px;
    border-bottom: 3px solid #0f172a;
  }
  .logo-box {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
  }
  .logo-sm {
    height: 54px;
    width: auto;
    object-fit: contain;
  }
  .logo-sri {
    height: 58px;
    width: auto;
    object-fit: contain;
  }
  .doc-title-center {
    text-align: center;
    flex: 1 1 auto;
  }
  .doc-title-center h1 {
    margin: 0;
    font-size: 17px;
    font-weight: 800;
    letter-spacing: 0.6px;
    color: #0f172a;
    text-transform: uppercase;
  }
  .doc-title-center .doc-sub {
    margin: 3px 0 0;
    font-size: 11px;
    font-weight: 600;
    color: #475569;
  }
  .accent-bar {
    height: 3px;
    background: linear-gradient(90deg, #b91c1c 0%, #0f172a 50%, #15803d 100%);
    margin-bottom: 12px;
  }

  /* Meta strip */
  .meta-strip {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 5px;
    padding: 7px 12px;
    font-size: 11px;
    color: #334155;
    margin-bottom: 12px;
  }
  .meta-strip strong { color: #0f172a; }

  /* KPI Cards */
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 10px;
    margin-bottom: 14px;
  }
  .kpi-card {
    border: 1px solid #cbd5e1;
    border-radius: 5px;
    padding: 9px 12px;
    background: #fff;
  }
  .kpi-card.kpi-adv { background: #fffbeb; border-color: #fcd34d; }
  .kpi-card.kpi-net { background: #ecfdf5; border-color: #6ee7b7; }
  .kpi-label {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: #475569;
  }
  .kpi-value {
    font-size: 17px;
    font-weight: 800;
    color: #0f172a;
    margin-top: 2px;
    font-variant-numeric: tabular-nums;
  }
  .kpi-adv .kpi-value { color: #b45309; }
  .kpi-net .kpi-value { color: #047857; }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5px;
  }
  thead th {
    background: #0f172a;
    color: #fff;
    padding: 7px 6px;
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    border: 1px solid #1e293b;
    text-align: center;
  }
  thead th.welder-th { text-align: left; padding-left: 8px; }
  thead th.num-th { text-align: right; padding-right: 8px; }
  thead th.holiday-head { background: #78350f; }
  .sub-date { font-size: 8.5px; font-weight: 500; opacity: 0.85; margin-top: 1px; }
  .hol-tag { font-size: 7.5px; font-weight: 800; color: #fde68a; margin-top: 1px; }

  tbody td {
    border: 1px solid #cbd5e1;
    padding: 6px 5px;
    vertical-align: middle;
  }
  tbody tr:nth-child(even) td { background: #f8fafc; }
  .sno { text-align: center; font-weight: 700; color: #475569; width: 28px; }
  .welder-col { text-align: left; padding-left: 8px !important; min-width: 130px; }
  .w-name { font-size: 11px; font-weight: 800; color: #0f172a; }
  .w-meta { font-size: 9px; color: #475569; margin-top: 2px; }

  .day-cell { text-align: center; width: 64px; }
  .holiday-cell { background: #fffbeb !important; }
  .status-badge {
    display: inline-block;
    width: 18px;
    height: 18px;
    line-height: 18px;
    border-radius: 4px;
    font-size: 9.5px;
    font-weight: 800;
  }
  .badge-p { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
  .badge-h { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
  .badge-a { background: #ffe4e6; color: #9f1239; border: 1px solid #fda4af; }
  .amt-line { font-size: 9px; font-weight: 700; color: #1e293b; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .ot-line { font-size: 7.5px; font-weight: 700; color: #4338ca; margin-top: 1px; }
  .hrs-line { font-size: 7.5px; color: #64748b; }
  .hol-pill {
    display: inline-block;
    font-size: 8.5px;
    font-weight: 700;
    color: #92400e;
    background: #fef3c7;
    border: 1px solid #fcd34d;
    border-radius: 3px;
    padding: 1px 5px;
  }
  .muted { color: #94a3b8; }

  .num { text-align: right; padding-right: 8px !important; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .adv-text { color: #b45309; }
  .net-val { color: #047857; font-size: 11px; font-weight: 800; }
  .extra-adv { font-size: 8px; font-weight: 700; color: #be123c; margin-top: 1px; }
  .ot-total { font-size: 8px; font-weight: 600; color: #4338ca; }

  .status-col { text-align: center; white-space: nowrap; width: 88px; }
  .pay-paid {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 3px;
    font-size: 8.5px;
    font-weight: 800;
    background: #dcfce7;
    color: #166534;
    border: 1px solid #86efac;
  }
  .pay-pending {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 3px;
    font-size: 8.5px;
    font-weight: 800;
    background: #fef3c7;
    color: #92400e;
    border: 1px solid #fcd34d;
  }
  .pay-none { font-size: 9px; color: #94a3b8; }
  .ref-line { font-size: 7.5px; color: #475569; margin-top: 2px; }

  tfoot td {
    background: #e2e8f0;
    border: 1px solid #94a3b8;
    padding: 7px 6px;
    font-size: 10.5px;
    font-weight: 800;
    color: #0f172a;
  }

  .section-block { margin-top: 16px; }
  .section-title {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: #0f172a;
    margin-bottom: 6px;
    padding-left: 8px;
    border-left: 3px solid #0f172a;
  }
  .adv-table thead th {
    background: #334155;
    border-color: #475569;
    text-align: left;
    padding: 5px 8px;
  }
  .adv-table tbody td { padding: 5px 8px; font-size: 10px; }

  /* Signatures */
  .signatures {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 40px;
    margin-top: 34px;
    padding-top: 8px;
  }
  .sig-box {
    text-align: center;
    border-top: 1px solid #64748b;
    padding-top: 6px;
    font-size: 10.5px;
    font-weight: 700;
    color: #334155;
  }
  .footer-note {
    margin-top: 14px;
    padding-top: 8px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    font-size: 9px;
    color: #64748b;
  }

  @media print {
    body { background: #fff; }
    .toolbar { display: none !important; }
    .page {
      max-width: none;
      margin: 0;
      border: 0;
      border-radius: 0;
      box-shadow: none;
      padding: 0;
    }
    tr { page-break-inside: avoid; }
    .section-block, .signatures { page-break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-title">Welders Weekly Payout Report — ${esc(formatShortDate(weeklyData.weekStart))} to ${esc(formatShortDate(weeklyData.weekEnd))}</div>
    <div class="toolbar-actions">
      <button class="btn btn-print" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  <div class="page">
    <div class="letterhead">
      <div class="logo-box">
        <img src="${smLogoUrl}" alt="The SM Groups" class="logo-sm" />
      </div>
      <div class="doc-title-center">
        <h1>Welders Weekly Payout Statement</h1>
        <p class="doc-sub">Attendance, Overtime, Advance Settlement &amp; Payment Summary</p>
      </div>
      <div class="logo-box">
        <img src="${sriLogoUrl}" alt="The Sri Tech" class="logo-sri" />
      </div>
    </div>
    <div class="accent-bar"></div>

    <div class="meta-strip">
      <div><strong>Pay Period:</strong> ${esc(formatShortDate(weeklyData.weekStart))} &ndash; ${esc(formatShortDate(weeklyData.weekEnd))}</div>
      <div><strong>Cycle:</strong> ${esc(cycleLabel)}</div>
      <div><strong>Generated:</strong> ${esc(generatedAt)}</div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Active Welders</div>
        <div class="kpi-value">${Number(totals.activeWelders || 0)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Days Worked</div>
        <div class="kpi-value">${Number(totals.totalDaysWorked || 0)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Gross Earned (incl. OT)</div>
        <div class="kpi-value">${formatINR(totals.grossEarned)}</div>
      </div>
      <div class="kpi-card kpi-adv">
        <div class="kpi-label">Total Advances</div>
        <div class="kpi-value">${formatINR(totals.totalAdvances)}</div>
      </div>
      <div class="kpi-card kpi-net">
        <div class="kpi-label">Net Payable</div>
        <div class="kpi-value">${formatINR(totals.netPayable)}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:28px;">#</th>
          <th class="welder-th">Welder</th>
          ${dayHeadersHtml}
          <th class="num-th">Earned</th>
          <th class="num-th">Advance</th>
          <th class="num-th">Net Payable</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRowsHtml}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="2" style="text-align:left;padding-left:8px;">GRAND TOTAL (${Number(totals.activeWelders || 0)} Welders)</td>
          <td colspan="${days.length}" style="text-align:center;">Days Worked: ${Number(totals.totalDaysWorked || 0)}${Number(totals.totalExtraAmount || 0) > 0 ? ` &bull; OT: ${Number(totals.totalExtraHours || 0)}h (${formatINR(totals.totalExtraAmount)})` : ''}</td>
          <td class="num">${formatINR(totals.grossEarned)}</td>
          <td class="num" style="color:#b45309;">${formatINR(totals.totalAdvances)}</td>
          <td class="num" style="color:#047857;">
            ${formatINR(totals.netPayable)}
            ${Number(totals.carryForward || 0) > 0 ? `<div style="font-size:8px;color:#be123c;">Extra Adv: ${formatINR(totals.carryForward)}</div>` : ''}
          </td>
          <td style="text-align:center;">&mdash;</td>
        </tr>
      </tfoot>
    </table>

    ${advancesSectionHtml}

    <div class="signatures">
      <div class="sig-box">Prepared By</div>
      <div class="sig-box">Verified By (Accounts)</div>
      <div class="sig-box">Approved By (Director)</div>
    </div>

    <div class="footer-note">
      <span>System-generated payout statement &bull; The SM Groups &amp; The Sri Tech (Civil &amp; Mechanical)</span>
      <span>P = Present &bull; H = Half Day &bull; A = Absent &bull; OT = Overtime</span>
    </div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=1200,height=820');
  if (!win) {
    return false;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  return true;
}
