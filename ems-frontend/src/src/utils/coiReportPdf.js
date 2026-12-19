import { formatPhoneNumber } from './phoneUtils';

/**
 * Generates an official, print-ready, high-resolution THE SM GROUPS PDF report for COI Trainer Leads.
 * Opens an isolated print preview with @page { size: A4 landscape; margin: 10mm; } so the user can immediately Save as PDF.
 *
 * @param {Array} leads - List of trainer lead objects
 * @param {Object} meta - Filter and summary metadata
 */
export const generateCoiReportPdf = (leads = [], meta = {}) => {
  if (!leads || leads.length === 0) {
    alert('No trainer lead records available to generate PDF report.');
    return;
  }

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Please allow popups to open and export the PDF report.');
    return;
  }

  const now = new Date();
  const formattedGeneratedDate = now.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const formattedGeneratedTime = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const tableRowsHtml = leads.map((item, index) => {
    const contactDate = item.initialContactDate
      ? new Date(item.initialContactDate)
      : (item.createdAt ? new Date(item.createdAt) : null);

    const formattedContactDate = contactDate
      ? `${contactDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} at ${contactDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}`
      : 'N/A';

    const salaryDisplay = item.salaryAmount && Number(item.salaryAmount) > 0
      ? `₹${Number(item.salaryAmount).toLocaleString('en-IN')} / ${item.salaryType || 'Month'}`
      : (item.salaryRemarks || 'Negotiable / Undisclosed');

    const assignedPerson = item.assignedPersonName || item.assignedTo?.name || 'COI Team';
    const assignedStaffId = item.assignedPersonStaffId || item.assignedTo?.employeeId || '';

    // Status color badge
    let statusBg = '#f1f5f9';
    let statusColor = '#334155';
    if (item.status === 'Hired / Selected') {
      statusBg = '#ecfdf5';
      statusColor = '#047857';
    } else if (item.status === 'Salary Negotiation') {
      statusBg = '#eff6ff';
      statusColor = '#1d4ed8';
    } else if (item.status === 'Interview Scheduled' || item.status === 'Demo Session') {
      statusBg = '#fef3c7';
      statusColor = '#b45309';
    } else if (item.status === 'Not Interested / Rejected') {
      statusBg = '#fef2f2';
      statusColor = '#b91c1c';
    }

    return `
      <tr style="border-bottom: 1px solid #e2e8f0; page-break-inside: avoid;">
        <td style="padding: 8px 6px; font-weight: bold; text-align: center; font-size: 11px; color: #475569;">
          ${index + 1}
        </td>
        <td style="padding: 8px 8px; font-size: 11px;">
          <div style="font-weight: bold; color: #0f172a;">
            ${item.trainerName || 'Candidate'}
            <span style="font-size: 9px; font-weight: bold; padding: 1px 6px; border-radius: 4px; margin-left: 6px; background-color: ${item.trainerCategory === 'Old Trainer' ? '#f3e8ff' : '#ecfdf5'}; color: ${item.trainerCategory === 'Old Trainer' ? '#7e22ce' : '#047857'}; border: 1px solid ${item.trainerCategory === 'Old Trainer' ? '#d8b4fe' : '#a7f3d0'};">
              ${item.trainerCategory === 'Old Trainer' ? '⭐ Old' : '🌱 New'}
            </span>
            ${item.tretQualified === 'Qualified' ? `
            <span style="font-size: 9px; font-weight: bold; padding: 1px 6px; border-radius: 4px; margin-left: 4px; background-color: #fef3c7; color: #92400e; border: 1px solid #fde68a;">
              🏆 TRET Qualified
            </span>` : ''}
          </div>
          <div style="color: #64748b; font-size: 10px; margin-top: 2px;">
            📞 ${formatPhoneNumber(item.phoneNumber)}
            ${item.email ? ` • ✉️ ${item.email}` : ''}
            ${item.aadharNumber ? ` • 🪪 Aadhaar: ${item.aadharNumber}` : ''}
            ${item.panNumber ? ` • 💳 PAN: ${item.panNumber}` : ''}
            ${item.location ? ` • 📍 ${item.location}` : ''}
          </div>
        </td>
        <td style="padding: 8px 8px; font-size: 11px;">
          <div style="font-weight: 700; color: ${item.company === 'Chemy Reach Pvt Ltd' ? '#1d4ed8' : '#DC2C2B'};">
            ${item.company || 'The SM Groups'}
          </div>
          <div style="color: #64748b; font-size: 10px;">${item.leadType || 'Trainer Hiring'}</div>
        </td>
        <td style="padding: 8px 8px; font-size: 11px;">
          <div style="font-weight: 600; color: #0f172a;">${assignedPerson}</div>
          ${assignedStaffId ? `<div style="color: #64748b; font-size: 10px; font-family: monospace;">(${assignedStaffId})</div>` : ''}
        </td>
        <td style="padding: 8px 8px; font-size: 10px; color: #334155;">
          ${formattedContactDate}
        </td>
        <td style="padding: 8px 8px; font-size: 11px; text-align: center;">
          <span style="display: inline-block; padding: 3px 7px; border-radius: 9999px; font-size: 10px; font-weight: bold; background-color: ${statusBg}; color: ${statusColor}; border: 1px solid rgba(0,0,0,0.06);">
            ${item.status || 'New'}
          </span>
        </td>
        <td style="padding: 8px 8px; font-size: 11px; font-weight: bold; color: #0f172a; white-space: nowrap;">
          ${salaryDisplay}
        </td>
        <td style="padding: 8px 8px; font-size: 10px; color: #475569; max-width: 220px; line-height: 1.35;">
          ${item.remarks || item.interactionHistory?.[item.interactionHistory.length - 1]?.discussionRemarks || '—'}
        </td>
      </tr>
    `;
  }).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>THE SM GROUPS — COI Trainer Hiring & Leads Report</title>
      <style>
        @page {
          size: A4 landscape;
          margin: 10mm 12mm;
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 0;
          background: #ffffff;
        }
        .report-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-bottom: 12px;
          margin-bottom: 14px;
          border-bottom: 2px solid #DC2C2B;
        }
        .brand-title {
          font-size: 20px;
          font-weight: 900;
          color: #DC2C2B;
          letter-spacing: -0.5px;
          margin: 0;
        }
        .report-subtitle {
          font-size: 13px;
          font-weight: 700;
          color: #1e293b;
          margin: 2px 0 0 0;
        }
        .report-meta {
          font-size: 10px;
          color: #64748b;
          margin-top: 3px;
        }
        .stats-summary {
          display: flex;
          gap: 12px;
          margin-bottom: 14px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 8px 12px;
        }
        .stat-item {
          font-size: 11px;
          color: #334155;
        }
        .stat-item strong {
          color: #0f172a;
          font-weight: 800;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 6px;
        }
        th {
          background-color: #f1f5f9;
          color: #1e293b;
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          padding: 7px 6px;
          border-bottom: 2px solid #cbd5e1;
          text-align: left;
        }
        .report-footer {
          margin-top: 16px;
          padding-top: 8px;
          border-top: 1px solid #e2e8f0;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 9px;
          color: #94a3b8;
        }
        .no-print-bar {
          background: #0f172a;
          color: #ffffff;
          padding: 8px 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          position: sticky;
          top: 0;
          z-index: 999;
          box-shadow: 0 2px 8px rgba(0,0,0,0.15);
        }
        @media print {
          .no-print-bar {
            display: none !important;
          }
        }
      </style>
    </head>
    <body>
      <div class="no-print-bar">
        <span style="font-size: 12px; font-weight: bold;">
          📄 Print Preview — Click "Save as PDF" in the destination dropdown
        </span>
        <button
          onclick="window.print()"
          style="background: #DC2C2B; color: #fff; border: none; padding: 6px 14px; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 12px;"
        >
          🖨️ Print / Save as PDF
        </button>
      </div>

      <div style="padding: 12px 14px;">
        <div class="report-header">
          <div>
            <h1 class="brand-title">THE SM GROUPS</h1>
            <h2 class="report-subtitle">COI (Center Of Information) — Trainer Hiring & Leads Report</h2>
            <div class="report-meta">
              Generated on: <strong>${formattedGeneratedDate} at ${formattedGeneratedTime}</strong>
              ${meta.generatedBy ? ` • By: <strong>${meta.generatedBy}</strong>` : ''}
              ${meta.filterDescription ? ` • Filter: ${meta.filterDescription}` : ''}
            </div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 16px; font-weight: 900; color: #0f172a;">${leads.length}</div>
            <div style="font-size: 10px; font-weight: 600; color: #64748b; text-transform: uppercase;">Total Candidates</div>
          </div>
        </div>

        <div class="stats-summary">
          <div class="stat-item">Total Profiles: <strong>${leads.length}</strong></div>
          <div class="stat-item">•</div>
          <div class="stat-item">Hired / Selected: <strong>${leads.filter(l => l.status === 'Hired / Selected').length}</strong></div>
          <div class="stat-item">•</div>
          <div class="stat-item">Salary Negotiation: <strong>${leads.filter(l => l.status === 'Salary Negotiation').length}</strong></div>
          <div class="stat-item">•</div>
          <div class="stat-item">Interviews / Demos: <strong>${leads.filter(l => ['Interview Scheduled', 'Demo Session'].includes(l.status)).length}</strong></div>
          <div class="stat-item">•</div>
          <div class="stat-item">Active in Pipeline: <strong>${leads.filter(l => !['Hired / Selected', 'Completed / Handled', 'Not Interested / Rejected'].includes(l.status)).length}</strong></div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 40px; text-align: center;">S.No</th>
              <th>Trainer Name & Contact</th>
              <th>Target Company & Type</th>
              <th>Assigned Person (Who Spoke)</th>
              <th>First Spoke (Date & Time)</th>
              <th style="text-align: center;">Status</th>
              <th>Salary Amount</th>
              <th>Remarks / Discussion Notes</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>

        <div class="report-footer">
          <div>THE SM GROUPS • Official COI Candidate Management System • Confidential</div>
          <div>Page 1 of 1 • System Generated Report</div>
        </div>
      </div>

      <script>
        // Auto trigger print dialog after page assets render
        window.onload = function() {
          setTimeout(function() {
            window.print();
          }, 400);
        };
      </script>
    </body>
    </html>
  `);

  printWindow.document.close();
};
