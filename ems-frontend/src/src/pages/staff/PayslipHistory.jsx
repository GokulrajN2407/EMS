import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Calendar, History, Receipt, Download, FileText, Printer } from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import Modal from '../../components/common/Modal';

const PayslipHistory = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await api.get('/payslips/history');
      const list = Array.isArray(res.data)
        ? res.data
        : (Array.isArray(res.data?.data) ? res.data.data : []);
      setHistory(list);
    } catch (err) {
      toast.error('Failed to load payslip history');
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  const getMonthName = (monthStr) => {
    if (!monthStr) return '';
    const [year, month] = monthStr.split('-');
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    return `${monthNames[parseInt(month, 10) - 1]} ${year}`;
  };

  const getPayslipFilename = (payslip) => {
    const staffObj = typeof payslip?.userId === 'object' ? payslip.userId : null;
    const staffId = staffObj?.staffId || payslip?.staffId || '';
    const name = staffObj?.name || payslip?.employeeName || 'Staff';

    // Format Month & Year logically: e.g. "October_2026"
    const monthStr = payslip?.month || '';
    const [year, monthNum] = monthStr.split('-');
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthName = monthNum ? (monthNames[parseInt(monthNum, 10) - 1] || monthNum) : '';

    const cleanId = (staffId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanName = (name || 'Staff').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanMonth = monthName ? `${monthName}_` : '';
    const cleanYear = year ? `${year}` : '';

    const idPrefix = cleanId ? `${cleanId}_` : '';
    return `${idPrefix}${cleanName}_Payslip_${cleanMonth}${cleanYear}.pdf`;
  };

  const handleDownloadPDF = async (payslip) => {
    try {
      const response = await api.get(`/payslips/${payslip._id}/download`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(blob);
      link.download = getPayslipFilename(payslip);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('PDF Payslip downloaded successfully!');
    } catch (err) {
      toast.error('Failed to download PDF Payslip');
      console.error(err);
    }
  };

  const handlePrintDocument = (payslip) => {
    if (!payslip) return;
    const employeeName = payslip.userId?.name || 'Staff Member';
    const staffId = payslip.userId?.staffId || '-';
    const monthFormatted = getMonthName(payslip.month);
    const departmentName = payslip.department || 'Operations';
    const designationName = payslip.designation || payslip.userId?.role?.toUpperCase() || '-';
    const formattedPayDate = payslip.payDate
      ? (new Date(payslip.payDate).toLocaleDateString('en-GB') !== 'Invalid Date'
        ? new Date(payslip.payDate).toLocaleDateString('en-GB')
        : payslip.payDate)
      : 'End of Month';

    const origin = window.location.origin;

    const allowanceRow = Number(payslip.allowances || 0) > 0 ? `
      <tr>
        <td class="col-desc">Allowance</td>
        <td class="col-amt">₹${Number(payslip.allowances).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const bonusRow = Number(payslip.bonus || 0) > 0 ? `
      <tr>
        <td class="col-desc">Performance Bonus</td>
        <td class="col-amt">₹${Number(payslip.bonus).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const lopRow = (Number(payslip.lopDeduction || 0) > 0 || Number(payslip.lopDays || 0) > 0) ? `
      <tr>
        <td class="col-desc">LOP Deduction (${payslip.lopDays || 0} days)</td>
        <td class="col-amt">- ₹${Number(payslip.lopDeduction || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const deductionsRow = Number(payslip.deductions || 0) > 0 ? `
      <tr>
        <td class="col-desc">Other Deductions</td>
        <td class="col-amt">- ₹${Number(payslip.deductions).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>` : '';

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${getPayslipFilename(payslip).replace(/\.pdf$/i, '')}</title>
  <style>f
    @page {
      size: A4 portrait;
      margin: 0;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 210mm;
      height: 297mm;
      background-color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      -webkit-font-smoothing: antialiased;
    }
    .print-sheet {
      position: relative;
      width: 210mm;
      height: 297mm;
      max-width: 210mm;
      max-height: 297mm;
      padding: 44px 58px 36px 58px;
      overflow: hidden;
      background-color: #ffffff;
    }
    .bg-watermark {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      object-fit: fill;
      z-index: 0;
      pointer-events: none;
    }
    .content-layer {
      position: relative;
      z-index: 10;
    }
    .logo-row {
      text-align: center;
      margin-bottom: 6px;
    }
    .logo-row img {
      height: 64px;
      max-width: 260px;
      object-fit: contain;
      display: inline-block;
    }
    .header-banner {
      display: table;
      width: 100%;
      margin-top: 10px;
    }
    .building-cell {
      display: table-cell;
      vertical-align: middle;
      width: 130px;
    }
    .building-cell img {
      height: 95px;
      width: auto;
      max-width: 125px;
      object-fit: contain;
      display: block;
    }
    .title-cell {
      display: table-cell;
      vertical-align: middle;
      padding-left: 20px;
    }
    .statement-title {
      font-size: 26px;
      font-weight: 900;
      color: #0B1528;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      margin: 0;
      font-family: inherit;
    }
    .divider-line {
      width: 100%;
      height: 1.5px;
      background-color: #94a3b8;
      margin-top: 10px;
      margin-bottom: 20px;
    }
    .info-list {
      margin-bottom: 22px;
      font-size: 13px;
    }
    .info-row {
      display: flex;
      align-items: center;
      margin-bottom: 8px;
    }
    .info-label {
      width: 140px;
      font-weight: 700;
      color: #0f172a;
      flex-shrink: 0;
    }
    .info-val {
      font-weight: 500;
      color: #1e293b;
    }
    .info-val-bold {
      font-weight: 800;
      color: #0f172a;
    }
    .table-section {
      margin-top: 20px;
      margin-bottom: 22px;
    }
    .section-title {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 8px;
    }
    .earnings-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #0f172a;
      font-size: 12.5px;
    }
    .earnings-table th {
      background-color: #000000 !important;
      color: #ffffff !important;
      font-weight: 700;
      text-align: center;
      padding: 7px 12px;
      border-right: 1.5px solid #0f172a;
      border-bottom: 1.5px solid #0f172a;
    }
    .earnings-table th:last-child {
      border-right: none;
    }
    .earnings-table td {
      padding: 6px 14px;
      border-bottom: 1px solid #334155;
      color: #0f172a;
    }
    .earnings-table td.col-desc {
      font-weight: 500;
      border-right: 1.5px solid #0f172a;
      width: 50%;
    }
    .earnings-table td.col-amt {
      text-align: center;
      font-weight: 500;
      width: 50%;
    }
    .earnings-table tr.total-row td {
      border-top: 2px solid #0f172a;
      border-bottom: none;
      font-weight: 800;
      background-color: #ffffff;
      padding: 8px 14px;
    }
    .bottom-payment {
      margin-top: 20px;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="print-sheet">
    <img src="${origin}/templates/payslip-bg.png" class="bg-watermark" alt="Background" />
    <div class="content-layer">
      <div class="logo-row">
        <img src="${origin}/templates/sm-groups-logo.png" alt="The SM Groups" />
      </div>
      <div class="header-banner">
        <div class="building-cell">
          <img src="${origin}/templates/building_sketch.png" alt="Building" />
        </div>
        <div class="title-cell">
          <h1 class="statement-title">PAYSLIP STATEMENT</h1>
        </div>
      </div>
      <div class="divider-line"></div>
      
      <div class="info-list">
        <div class="info-row">
          <span class="info-label">Month</span>
          <span class="info-val">: ${monthFormatted}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Employee Name</span>
          <span class="info-val-bold">: ${employeeName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Employee ID</span>
          <span class="info-val">: ${staffId}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Department</span>
          <span class="info-val">: ${departmentName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Designation</span>
          <span class="info-val">: ${designationName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Pay Date</span>
          <span class="info-val">: ${formattedPayDate}</span>
        </div>
      </div>

      <div class="table-section">
        <div class="section-title">Earnings</div>
        <table class="earnings-table">
          <thead>
            <tr>
              <th style="width: 50%;">Description</th>
              <th style="width: 50%;">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="col-desc">Basic Salary</td>
              <td class="col-amt">₹${Number(payslip.basicSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>
            ${allowanceRow}
            ${bonusRow}
            ${lopRow}
            ${deductionsRow}
            <tr class="total-row">
              <td class="col-desc" style="text-align: center; font-weight: 800;">Total Earnings</td>
              <td class="col-amt" style="font-weight: 800;">₹${Number(payslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="bottom-payment">
        <div class="info-row">
          <span class="info-label">Net Pay</span>
          <span class="info-val-bold">: ₹${Number(payslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Bank Account</span>
          <span class="info-val">: ${payslip.bankAccount || payslip.userId?.bankAccount || '-'}</span>
        </div>
        <div class="info-row">
          <span class="info-label">IFSC Code</span>
          <span class="info-val" style="text-transform: uppercase;">: ${payslip.ifscCode || payslip.userId?.ifscCode || '-'}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Payment Mode</span>
          <span class="info-val">: ${payslip.paymentMode || 'Bank Transfer'}</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

    const printFrame = document.createElement('iframe');
    printFrame.style.position = 'fixed';
    printFrame.style.top = '-9999px';
    printFrame.style.left = '-9999px';
    printFrame.style.width = '210mm';
    printFrame.style.height = '297mm';
    printFrame.style.border = 'none';
    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentWindow.document;
    frameDoc.open();
    frameDoc.write(html);
    frameDoc.close();

    const triggerPrint = () => {
      try {
        printFrame.contentWindow.focus();
        printFrame.contentWindow.print();
      } catch (e) {
        console.error('Iframe print failed, falling back to window.open', e);
        const win = window.open('', '_blank');
        if (win) {
          win.document.write(html);
          win.document.close();
          win.focus();
          setTimeout(() => { win.print(); }, 400);
        }
      } finally {
        setTimeout(() => {
          if (document.body.contains(printFrame)) {
            document.body.removeChild(printFrame);
          }
        }, 60000);
      }
    };

    const imgs = frameDoc.querySelectorAll('img');
    let loadedCount = 0;
    const totalCount = imgs.length;

    if (totalCount === 0) {
      setTimeout(triggerPrint, 150);
    } else {
      let triggered = false;
      const onAllDone = () => {
        if (!triggered) {
          triggered = true;
          setTimeout(triggerPrint, 250);
        }
      };

      imgs.forEach(img => {
        if (img.complete) {
          loadedCount++;
          if (loadedCount >= totalCount) onAllDone();
        } else {
          img.onload = img.onerror = () => {
            loadedCount++;
            if (loadedCount >= totalCount) onAllDone();
          };
        }
      });
      setTimeout(onAllDone, 1200);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 pb-12">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">My Payslips</h1>
        <p className="text-sm text-slate-500 mt-1">View and print your monthly payslips, allowances, and loss-of-pay details.</p>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-6">
        <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
          <History className="text-primary" size={20} />
          Payslip History
        </h2>

        {loading ? (
          <div className="py-24 text-center text-slate-500 flex flex-col items-center justify-center gap-2">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
            <span className="text-sm font-medium mt-2">Loading your payslips...</span>
          </div>
        ) : (!Array.isArray(history) || history.length === 0) ? (
          <div className="py-24 border border-dashed border-slate-200 rounded-xl text-center text-slate-400 flex flex-col items-center justify-center gap-2">
            <Receipt size={36} />
            <span className="text-sm font-medium">No payslips generated for your account yet.</span>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-100 rounded-xl">
            <table className="w-full text-left border-collapse" aria-label="Personal payslip list">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="p-4">Month</th>
                  <th className="p-4 text-right">Basic Pay</th>
                  <th className="p-4 text-right">Allowances</th>
                  <th className="p-4 text-right">LOP Deduction</th>
                  <th className="p-4 text-right">Net Take-Home</th>
                  <th className="p-4">Processed Date</th>
                  <th className="p-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-600">
                {(Array.isArray(history) ? history : []).map((payslip) => (
                  <tr key={payslip._id || payslip.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-4 font-bold text-slate-800 flex items-center gap-2">
                      <Calendar size={16} className="text-primary" />
                      {getMonthName(payslip.month)}
                    </td>
                    <td className="p-4 text-right font-medium">₹{Number(payslip.basicSalary || 0).toLocaleString('en-IN')}</td>
                    <td className="p-4 text-right text-green-600 font-medium">+₹{Number(payslip.allowances || 0).toLocaleString('en-IN')}</td>
                    <td className="p-4 text-right text-red-500 font-medium">
                      {payslip.lopDays > 0 ? `-₹${Number(payslip.lopDeduction || 0).toLocaleString('en-IN')} (${payslip.lopDays}d)` : 'None'}
                    </td>
                    <td className="p-4 text-right font-bold text-slate-850">₹{Number(payslip.netSalary || 0).toLocaleString('en-IN')}</td>
                    <td className="p-4 text-xs text-slate-400">
                      {new Date(payslip.generatedAt || payslip.createdAt || Date.now()).toLocaleString()}
                    </td>
                    <td className="p-4 text-center">
                      <button
                        onClick={() => {
                          setSelectedPayslip(payslip);
                          setIsDetailOpen(true);
                        }}
                        className="bg-slate-100 hover:bg-primary hover:text-white text-slate-600 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1 mx-auto"
                      >
                        <FileText size={12} />
                        View / Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payslip Statement Detail Modal - PDF Document View */}
      {selectedPayslip && (
        <Modal
          isOpen={isDetailOpen}
          onClose={() => setIsDetailOpen(false)}
          title="Payslip Statement Preview"
          maxWidth="max-w-4xl sm:max-w-4xl w-full"
        >
          <div className="space-y-4">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100/90 p-2.5 rounded-xl border border-slate-200 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold uppercase text-[11px] bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Official Statement
                </span>
                <span className="text-slate-500 font-medium">Format: Official A4 PDF Layout</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintDocument(selectedPayslip)}
                  className="bg-white hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-lg border border-slate-200 font-bold flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <Printer size={14} /> Print
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPDF(selectedPayslip)}
                  className="bg-primary hover:bg-primary-dark text-white px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 shadow-sm shadow-primary/20 transition-all text-xs"
                >
                  <Download size={14} /> Download PDF
                </button>
              </div>
            </div>

            {/* Document Paper Container (Exact A4 PDF Background & Layout) */}
            <div className="w-full overflow-x-auto p-1 sm:p-3 flex justify-center bg-slate-200/50 rounded-2xl border border-slate-200">
              <div
                id="printable-staff-payslip"
                style={{
                  backgroundImage: "url('/templates/payslip-bg.png')",
                  backgroundSize: '100% 100%',
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: 'center',
                  width: '720px',
                  height: '1018px'
                }}
                className="relative bg-white border border-slate-300 rounded-xl shadow-xl px-[66px] pt-[48px] pb-[40px] overflow-hidden text-slate-900 font-sans w-[720px] h-[1018px] max-w-full shrink-0 flex flex-col justify-start select-none"
              >
                <div>
                  {/* Header Content: Official Logo */}
                  <div className="relative z-10">
                    <div className="flex justify-center pb-1">
                      <img
                        src="/templates/sm-groups-logo.png"
                        alt="The SM Groups - Behind a thing"
                        className="h-[68px] w-auto max-w-[280px] object-contain"
                      />
                    </div>

                    {/* Building Sketch & Statement Title */}
                    <div className="mt-3 flex items-center gap-6">
                      <img
                        src="/templates/building_sketch.png"
                        alt="Building Sketch"
                        className="h-[105px] w-auto object-contain shrink-0"
                      />
                      <h3 className="text-[28px] font-black text-[#0B1528] tracking-wider uppercase font-sans">
                        PAYSLIP STATEMENT
                      </h3>
                    </div>

                    {/* Divider Line */}
                    <div className="w-full h-[1.5px] bg-slate-400 mt-3 mb-5"></div>
                  </div>

                  {/* Employee Details (Vertical List, Exact Spacing) */}
                  <div className="relative z-10 space-y-[9px] text-[13.5px] text-slate-900 mb-6">
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Month</span>
                      <span className="font-medium text-slate-800">: {getMonthName(selectedPayslip.month)}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Employee Name</span>
                      <span className="font-extrabold text-slate-900">: {selectedPayslip.userId?.name || 'Staff Member'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Employee ID</span>
                      <span className="font-medium text-slate-800">: {selectedPayslip.userId?.staffId || '-'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Department</span>
                      <span className="font-medium text-slate-800">: {selectedPayslip.department || 'Operations'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Designation</span>
                      <span className="font-medium text-slate-800">: {selectedPayslip.designation || selectedPayslip.userId?.role?.toUpperCase() || '-'}</span>
                    </div>
                    <div className="flex items-center">
                      <span className="font-bold text-slate-900 w-[145px] shrink-0">Pay Date</span>
                      <span className="font-medium text-slate-800">
                        : {selectedPayslip.payDate ? (new Date(selectedPayslip.payDate).toLocaleDateString('en-GB') !== 'Invalid Date' ? new Date(selectedPayslip.payDate).toLocaleDateString('en-GB') : selectedPayslip.payDate) : 'End of Month'}
                      </span>
                    </div>
                  </div>

                  {/* Earnings Table */}
                  <div className="relative z-10 space-y-2 mb-6 mt-6">
                    <h4 className="text-[14px] font-bold text-slate-900">Earnings</h4>

                    <div className="border border-slate-900 overflow-hidden text-[13px]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-black text-white font-bold h-[28px]">
                            <th className="px-4 text-center border-r border-slate-900 w-1/2">Description</th>
                            <th className="px-4 text-center w-1/2">Amount (INR)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 text-slate-800">
                          <tr className="border-b border-slate-900 h-[24px]">
                            <td className="px-4 font-medium border-r border-slate-900">Basic Salary</td>
                            <td className="px-4 text-center font-medium">₹{Number(selectedPayslip.basicSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </tr>
                          {Number(selectedPayslip.allowances || 0) > 0 && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">Allowance</td>
                              <td className="px-4 text-center font-medium">
                                ₹{Number(selectedPayslip.allowances).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                          {Number(selectedPayslip.bonus || 0) > 0 && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">Performance Bonus</td>
                              <td className="px-4 text-center font-medium">
                                ₹{Number(selectedPayslip.bonus).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                          {(Number(selectedPayslip.lopDeduction || 0) > 0 || Number(selectedPayslip.lopDays || 0) > 0) && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">
                                LOP Deduction ({selectedPayslip.lopDays || 0} days)
                              </td>
                              <td className="px-4 text-center font-medium">
                                - ₹{Number(selectedPayslip.lopDeduction || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )}
                          {Number(selectedPayslip.deductions || 0) > 0 && (
                            <tr className="border-b border-slate-900 h-[24px]">
                              <td className="px-4 font-medium border-r border-slate-900">Other Deductions</td>
                              <td className="px-4 text-center font-medium">- ₹{Number(selectedPayslip.deductions).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            </tr>
                          )}
                          <tr className="font-bold border-t-2 border-slate-900 text-slate-900 bg-white h-[26px]">
                            <td className="px-4 text-center border-r border-slate-900 font-bold">
                              Total Earnings
                            </td>
                            <td className="px-4 text-center font-bold">
                              ₹{Number(selectedPayslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Bottom Payment Details (Vertical List, Exact Spacing) */}
                  <div className="relative z-10 grid grid-cols-2 gap-6 pt-5 text-[13.5px]">
                    {/* Left: Net Pay, Bank Account, IFSC Code & Payment Mode */}
                    <div className="space-y-[9px] text-slate-900">
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">Net Pay</span>
                        <span className="font-bold text-slate-900">: ₹{Number(selectedPayslip.netSalary || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">Bank Account</span>
                        <span className="font-medium text-slate-800">: {selectedPayslip.bankAccount || selectedPayslip.userId?.bankAccount || '-'}</span>
                      </div>
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">IFSC Code</span>
                        <span className="font-medium text-slate-800 uppercase">: {selectedPayslip.ifscCode || selectedPayslip.userId?.ifscCode || '-'}</span>
                      </div>
                      <div className="flex items-center">
                        <span className="font-bold w-[145px] shrink-0">Payment Mode</span>
                        <span className="font-medium text-slate-800">: {selectedPayslip.paymentMode || 'Bank Transfer'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Action Footer */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleDownloadPDF(selectedPayslip)}
                className="flex-1 bg-primary hover:bg-primary-dark text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-all flex justify-center items-center gap-2 shadow-md shadow-primary/25"
              >
                <Download size={15} /> Download PDF
              </button>
              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-5 rounded-xl text-xs transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </motion.div>
  );
};

export default PayslipHistory;
