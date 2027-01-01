/**
 * Handles invoice creation, payment settlement, and PDF export orchestration.
 */
class BillingService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   * @param {import('../documents/documentsService').DocumentsService} documentsService PDF helper.
   */
  constructor(dbPool, documentsService) {
    this.dbPool = dbPool;
    this.documentsService = documentsService;
  }

  /**
   * Marks an invoice as paid and records an audit log entry.
   *
   * @param {number} invoiceId Invoice primary key.
   * @param {number} actorUserId Authenticated clerk/admin ID.
   * @returns {Promise<Object>} Updated invoice summary.
   */
  async markPaid(invoiceId, actorUserId) {
    const [result] = await this.dbPool.execute(
      `UPDATE invoices SET status = 'PAID', paid_at = NOW() WHERE id = ?`,
      [invoiceId]
    );
    if (result.affectedRows === 0) {
      throw Object.assign(new Error('Invoice not found.'), { statusCode: 404 });
    }

    await this.dbPool.execute(
      `INSERT INTO audit_logs (actor_user_id, action, resource, resource_id, severity)
       VALUES (?, 'INVOICE_PAID', 'invoices', ?, 'MEDIUM')`,
      [actorUserId, String(invoiceId)]
    );

    return { invoiceId, status: 'PAID' };
  }

  /**
   * Loads invoice details and builds a PDF buffer for download.
   *
   * @param {number} invoiceId Invoice primary key.
   * @returns {Promise<{ invoiceNo: string, pdfBuffer: Buffer }>} PDF payload.
   */
  async generateInvoicePdf(invoiceId) {
    const [rows] = await this.dbPool.execute(
      `SELECT i.invoice_no, i.total, u.full_name AS patient_name
       FROM invoices i
       JOIN users u ON u.id = i.patient_id
       WHERE i.id = ? LIMIT 1`,
      [invoiceId]
    );
    const row = rows[0];
    if (!row) {
      throw Object.assign(new Error('Invoice not found.'), { statusCode: 404 });
    }

    const pdfBuffer = await this.documentsService.renderInvoicePdf({
      invoiceNo: row.invoice_no,
      patientName: row.patient_name,
      items: [{ label: 'Clinical & Facility Charges', amount: Number(row.total) }],
      total: Number(row.total),
    });

    return { invoiceNo: row.invoice_no, pdfBuffer };
  }
}

module.exports = { BillingService };
