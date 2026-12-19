import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';

const formatCurrency = (amount) =>
  `INR ${(Number(amount) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

/**
 * Streams a modern executive Estimation PDF styled with the selected Company's
 * logo, themeColor, and dark-navy accent bars.
 */
export function generateEstimationPdf(estimation, company, stream) {
  const doc = new PDFDocument({ size: 'A4', margin: 0 });
  doc.pipe(stream);

  const navy = '#0f2942';
  const accent = company?.themeColor || '#d60000';
  const pageW = doc.page.width; // 595.28
  const pageH = doc.page.height; // 841.89

  // Top Header Banner (Navy + Accent)
  doc.rect(0, 0, pageW, 92).fill('#ffffff');
  doc.polygon([230, 0], [pageW, 0], [pageW, 92], [260, 92]).fill(navy);
  doc.polygon([215, 0], [232, 0], [262, 92], [245, 92]).fill(accent);

  // Company Logo + Name (Left)
  let nameX = 36;
  if (company?.logo) {
    try {
      let logoSource = null;
      if (company.logo.startsWith('data:image/')) {
        const base64 = company.logo.split(',')[1];
        if (base64) logoSource = Buffer.from(base64, 'base64');
      } else {
        const rel = company.logo.replace(/^\/+/, '');
        const candidates = [
          path.join(process.cwd(), rel),
          path.join(process.cwd(), '..', 'ems-frontend', rel),
          path.join(process.cwd(), '..', 'ems-frontend', 'dist', rel)
        ];
        const found = candidates.find((p) => fs.existsSync(p));
        if (found) logoSource = found;
      }
      if (logoSource) {
        doc.image(logoSource, 34, 20, { fit: [48, 48] });
        nameX = 90;
      }
    } catch (_) {}
  }

  doc.fillColor(navy).fontSize(15).font('Helvetica-Bold')
    .text(company?.name || 'THE SM GROUPS', nameX, 30, { width: 135 });
  if (company?.gst) {
    doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
      .text(`GSTIN: ${company.gst}`, nameX, doc.y + 2, { width: 135 });
  }

  // Contact Info inside Navy Banner (Right)
  doc.fillColor('#ffffff').fontSize(8).font('Helvetica');
  if (company?.phone) doc.text(`Ph: ${company.phone}`, 275, 22, { width: 290 });
  if (company?.email) doc.text(`Email: ${company.email}`, 275, 36, { width: 290 });
  if (company?.address) doc.text(company.address, 275, 50, { width: 290 });

  // Metadata Row
  let y = 114;
  doc.fillColor(accent).fontSize(8.5).font('Helvetica-Bold').text('PREPARED FOR', 40, y);
  doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text(estimation.client?.name || '-', 40, y + 13, { width: 180 });
  doc.fillColor('#475569').fontSize(8.5).font('Helvetica');
  if (estimation.client?.company) doc.text(estimation.client.company, 40, doc.y + 2, { width: 180 });
  if (estimation.client?.address) doc.text(estimation.client.address, 40, doc.y + 2, { width: 180 });

  doc.fillColor(navy).fontSize(20).font('Helvetica-Bold')
    .text('ESTIMATION', 210, y + 4, { width: 175, align: 'center' });

  doc.fillColor('#475569').fontSize(8.5).font('Helvetica')
    .text(`Est. No : ${estimation.estimationNumber}`, 395, y + 2, { width: 160, align: 'right' })
    .text(`Date : ${formatDate(estimation.createdAt)}`, 395, y + 16, { width: 160, align: 'right' })
    .text(`Valid Until : ${formatDate(estimation.validUntil)}`, 395, y + 30, { width: 160, align: 'right' });

  y = Math.max(doc.y, y + 54) + 18;

  // Two-tone Table Header
  doc.rect(40, y, 250, 24).fill(navy);
  doc.rect(290, y, 265, 24).fill(accent);
  doc.fillColor('#ffffff').fontSize(8.5).font('Helvetica-Bold');
  doc.text('ITEM / DESCRIPTION', 48, y + 7, { width: 235 });
  doc.text('QTY', 295, y + 7, { width: 35, align: 'right' });
  doc.text('RATE', 335, y + 7, { width: 65, align: 'right' });
  doc.text('DISC%', 405, y + 7, { width: 40, align: 'right' });
  doc.text('TAX%', 448, y + 7, { width: 38, align: 'right' });
  doc.text('TOTAL', 490, y + 7, { width: 58, align: 'right' });

  y += 24;

  // Table Rows
  doc.font('Helvetica').fontSize(8.5);
  (estimation.items || []).forEach((item, idx) => {
    if (y > 670) {
      doc.addPage();
      y = 40;
    }
    const rowH = Math.max(22, doc.heightOfString(item.description || '', { width: 235 }) + 10);
    doc.rect(40, y, 515, rowH).fill(idx % 2 === 0 ? '#f8fafc' : '#ffffff');
    doc.fillColor('#0f172a');
    doc.text(item.description || '', 48, y + 6, { width: 235 });
    doc.text(String(item.quantity ?? 0), 295, y + 6, { width: 35, align: 'right' });
    doc.text((Number(item.unitPrice) || 0).toFixed(2), 335, y + 6, { width: 65, align: 'right' });
    doc.text(`${item.discountPercent ?? 0}%`, 405, y + 6, { width: 40, align: 'right' });
    doc.text(`${item.taxPercent ?? 0}%`, 448, y + 6, { width: 38, align: 'right' });
    doc.font('Helvetica-Bold').text((Number(item.lineTotal) || 0).toFixed(2), 490, y + 6, { width: 58, align: 'right' });
    doc.font('Helvetica');
    y += rowH;
  });

  y += 16;

  // Bank Details (Left) & Totals (Right)
  const leftBlockY = y;
  if (company?.bankDetails?.bankName || company?.bankDetails?.accountNumber) {
    const b = company.bankDetails;
    doc.fillColor(navy).fontSize(9).font('Helvetica-Bold').text('BANK / PAYMENT DETAILS', 40, leftBlockY);
    doc.fillColor('#475569').fontSize(8).font('Helvetica')
      .text(`A/C Name: ${b.accountName || company.name}`, 40, doc.y + 3)
      .text(`Bank: ${b.bankName || '-'} | Branch: ${b.branchName || '-'}`, 40, doc.y + 2)
      .text(`A/C No: ${b.accountNumber || '-'} | IFSC: ${b.ifscCode || '-'}`, 40, doc.y + 2);
  }

  let sumY = leftBlockY;
  doc.fillColor('#475569').fontSize(8.5).font('Helvetica')
    .text('Subtotal', 355, sumY, { width: 90, align: 'right' })
    .fillColor('#0f172a').text(formatCurrency(estimation.subtotal), 450, sumY, { width: 100, align: 'right' });
  sumY += 16;
  doc.fillColor('#475569').text('Discount', 355, sumY, { width: 90, align: 'right' })
    .fillColor('#0f172a').text(`- ${formatCurrency(estimation.discountTotal)}`, 450, sumY, { width: 100, align: 'right' });
  sumY += 16;
  doc.fillColor('#475569').text('Tax (GST)', 355, sumY, { width: 90, align: 'right' })
    .fillColor('#0f172a').text(formatCurrency(estimation.taxTotal), 450, sumY, { width: 100, align: 'right' });
  sumY += 20;

  doc.rect(355, sumY, 95, 24).fill(navy);
  doc.rect(450, sumY, 105, 24).fill(accent);
  doc.fillColor('#ffffff').fontSize(9.5).font('Helvetica-Bold')
    .text('GRAND TOTAL', 360, sumY + 7, { width: 85, align: 'center' })
    .text(formatCurrency(estimation.grandTotal), 452, sumY + 7, { width: 98, align: 'right' });

  // Signature Blocks
  const sigY = 710;
  doc.moveTo(40, sigY).lineTo(220, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
  doc.fillColor(navy).fontSize(9).font('Helvetica-Bold')
    .text('Team Head Signature', 40, sigY + 6, { width: 180, align: 'center' });
  doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
    .text('Authorized Signatory', 40, sigY + 18, { width: 180, align: 'center' });

  doc.moveTo(355, sigY).lineTo(555, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
  doc.fillColor(navy).fontSize(9).font('Helvetica-Bold')
    .text('Accounts Team Head Signature', 355, sigY + 6, { width: 200, align: 'center' });
  doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
    .text('Approved By', 355, sigY + 18, { width: 200, align: 'center' });

  // Bottom Footer Bar
  doc.rect(0, pageH - 28, pageW * 0.55, 28).fill(navy);
  doc.rect(pageW * 0.55, pageH - 28, pageW * 0.45, 28).fill(accent);

  doc.end();
}
