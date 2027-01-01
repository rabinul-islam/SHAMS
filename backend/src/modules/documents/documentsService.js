const QRCode = require('qrcode');
const puppeteer = require('puppeteer');

/**
 * Generates QR codes and printable PDF documents (invoices and prescriptions) via Puppeteer.
 */
class DocumentsService {
  /**
   * Renders a QR payload into a PNG data URL.
   *
   * @param {string} payload Encoded check-in or verification string.
   * @returns {Promise<string>} Base64 PNG data URL.
   */
  async buildQrDataUrl(payload) {
    return QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 2, width: 220 });
  }

  /**
   * Shared helper that launches headless Chromium and converts HTML to an A4 PDF buffer.
   *
   * @param {string} html Complete HTML document markup.
   * @returns {Promise<Buffer>} Generated PDF binary buffer.
   */
  async htmlToPdfBuffer(html) {
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({ format: 'A4', printBackground: true });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  /**
   * Renders a printable invoice HTML template into a PDF buffer.
   *
   * @param {Object} invoice Invoice record and line items.
   * @param {string} invoice.invoiceNo Invoice identifier.
   * @param {string} invoice.patientName Patient full name.
   * @param {Array<{ label: string, amount: number }>} invoice.items Line items.
   * @param {number} invoice.total Total payable amount.
   * @returns {Promise<Buffer>} PDF binary buffer.
   */
  async renderInvoicePdf(invoice) {
    const rowsHtml = (invoice.items || [])
      .map(
        (item) =>
          `<tr><td>${item.label}</td><td style="text-align:right;">$${Number(item.amount).toFixed(2)}</td></tr>`
      )
      .join('');

    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Arial, sans-serif; color: #0F2744; padding: 32px; }
            h1 { margin: 0 0 8px; font-size: 22px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border-bottom: 1px solid #E5E9F0; padding: 10px 8px; font-size: 13px; }
            th { text-align: left; background: #F5F7FA; }
            .total { font-weight: 700; font-size: 15px; }
          </style>
        </head>
        <body>
          <h1>SHAMS Hospital — Invoice ${invoice.invoiceNo}</h1>
          <div>Patient: <strong>${invoice.patientName}</strong></div>
          <table>
            <thead><tr><th>Service</th><th style="text-align:right;">Amount</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr class="total">
                <td>Total</td>
                <td style="text-align:right;">$${Number(invoice.total).toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </body>
      </html>`;

    return this.htmlToPdfBuffer(html);
  }

  /**
   * Renders a printable clinical prescription HTML template into a PDF buffer.
   *
   * @param {Object} rx Prescription record and medication lines.
   * @param {number|string} rx.prescriptionId Prescription identifier.
   * @param {string} rx.patientName Patient full name.
   * @param {string} rx.doctorName Prescribing doctor name.
   * @param {string} [rx.instructions] Patient usage instructions.
   * @param {Array<{ drugName: string, dosage: string, frequency: string, duration: string }>} rx.items
   * @returns {Promise<Buffer>} PDF binary buffer.
   */
  async renderPrescriptionPdf(rx) {
    const rowsHtml = (rx.items || [])
      .map(
        (item) =>
          `<tr>
            <td>${item.drugName}</td>
            <td>${item.dosage}</td>
            <td>${item.frequency}</td>
            <td>${item.duration}</td>
          </tr>`
      )
      .join('');

    const html = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Arial, sans-serif; color: #0F2744; padding: 32px; }
            h1 { margin: 0 0 6px; font-size: 22px; color: #0D9488; }
            table { width: 100%; border-collapse: collapse; margin-top: 18px; }
            th, td { border-bottom: 1px solid #E5E9F0; padding: 10px 8px; font-size: 13px; text-align: left; }
            th { background: #F0FDFA; }
            .notes { margin-top: 18px; padding: 12px; background: #F5F7FA; border-radius: 6px; font-size: 13px; }
          </style>
        </head>
        <body>
          <h1>SHAMS Hospital — Prescription #${rx.prescriptionId}</h1>
          <div>Patient: <strong>${rx.patientName}</strong> · Doctor: <strong>${rx.doctorName}</strong></div>
          <table>
            <thead>
              <tr><th>Medication</th><th>Dosage</th><th>Frequency</th><th>Duration</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div class="notes"><strong>Instructions:</strong> ${rx.instructions || 'Follow as directed.'}</div>
        </body>
      </html>`;

    return this.htmlToPdfBuffer(html);
  }
}

module.exports = { DocumentsService };
