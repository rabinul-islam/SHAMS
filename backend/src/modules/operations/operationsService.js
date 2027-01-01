/**
 * Provides MySQL queries and state updates for Beds, Lab Orders, Pharmacy,
 * Notifications, Audit Logs, and Prescription PDF payloads.
 */
class OperationsService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   * @param {import('../notifications/mailerService').MailerService} mailerService Mailer service.
   * @param {import('../documents/documentsService').DocumentsService} documentsService PDF service.
   */
  constructor(dbPool, mailerService, documentsService) {
    this.dbPool = dbPool;
    this.mailerService = mailerService;
    this.documentsService = documentsService;
  }

  /**
   * Lists hospital beds optionally filtered by ward or status.
   *
   * @param {{ ward?: string, status?: string }} [filters] Query filters.
   * @returns {Promise<Array<Object>>} Bed rows.
   */
  async listBeds({ ward = '', status = '' } = {}) {
    const params = [];
    let sql = `
      SELECT wb.id, wb.ward_name, wb.bed_code, wb.bed_type, wb.status,
             wb.patient_id, wb.admitted_at, u.full_name AS patient_name
      FROM wards_beds wb
      LEFT JOIN users u ON u.id = wb.patient_id
      WHERE 1=1
    `;
    if (ward) {
      sql += ' AND wb.ward_name = ?';
      params.push(ward);
    }
    if (status) {
      sql += ' AND wb.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY wb.bed_code ASC';
    const [rows] = await this.dbPool.execute(sql, params);
    return rows;
  }

  /**
   * Assigns or discharges a patient on a bed inside a transaction.
   *
   * @param {number} bedId Bed primary key.
   * @param {{ action: 'ASSIGN'|'DISCHARGE'|'MAINTENANCE', patientId?: number|null }} payload Action details.
   * @returns {Promise<Object>} Updated bed assignment.
   */
  async updateBedAssignment(bedId, { action, patientId = null }) {
    if (action === 'ASSIGN') {
      if (!patientId) {
        throw Object.assign(new Error('patientId is required to assign a bed.'), { statusCode: 400 });
      }
      const [res] = await this.dbPool.execute(
        `UPDATE wards_beds SET status = 'OCCUPIED', patient_id = ?, admitted_at = NOW() WHERE id = ?`,
        [Number(patientId), bedId]
      );
      if (res.affectedRows === 0) throw Object.assign(new Error('Bed not found.'), { statusCode: 404 });
      return { bedId, status: 'OCCUPIED', patientId: Number(patientId) };
    }

    const nextStatus = action === 'MAINTENANCE' ? 'MAINTENANCE' : 'AVAILABLE';
    const [res] = await this.dbPool.execute(
      `UPDATE wards_beds SET status = ?, patient_id = NULL, admitted_at = NULL WHERE id = ?`,
      [nextStatus, bedId]
    );
    if (res.affectedRows === 0) throw Object.assign(new Error('Bed not found.'), { statusCode: 404 });
    return { bedId, status: nextStatus, patientId: null };
  }

  /**
   * Lists lab orders with patient and ordering-doctor names.
   *
   * @returns {Promise<Array<Object>>} Lab order rows.
   */
  async listLabOrders() {
    const [rows] = await this.dbPool.execute(
      `SELECT lo.id, lo.test_name, lo.priority, lo.status, lo.result_summary, lo.created_at,
              p.full_name AS patient_name, d.full_name AS ordered_by_name
       FROM lab_orders lo
       JOIN users p ON p.id = lo.patient_id
       LEFT JOIN users d ON d.id = lo.ordered_by
       ORDER BY lo.created_at DESC`
    );
    return rows;
  }

  /**
   * Creates a new laboratory order.
   *
   * @param {{ patientId: number, orderedBy: number, testName: string, priority?: 'NORMAL'|'URGENT' }} input
   * @returns {Promise<{ labOrderId: number }>} Created ID.
   */
  async createLabOrder({ patientId, orderedBy, testName, priority = 'NORMAL' }) {
    const [res] = await this.dbPool.execute(
      `INSERT INTO lab_orders (patient_id, ordered_by, test_name, priority, status)
       VALUES (?, ?, ?, ?, 'PENDING')`,
      [Number(patientId), Number(orderedBy), testName.trim(), priority]
    );
    return { labOrderId: res.insertId };
  }

  /**
   * Updates lab order status and optional result summary.
   *
   * @param {number} orderId Lab order ID.
   * @param {{ status: 'PENDING'|'PROCESSING'|'COMPLETED', resultSummary?: string|null }} input
   * @returns {Promise<Object>} Updated status.
   */
  async updateLabOrder(orderId, { status, resultSummary = null }) {
    const [res] = await this.dbPool.execute(
      `UPDATE lab_orders SET status = ?, result_summary = COALESCE(?, result_summary) WHERE id = ?`,
      [status, resultSummary, orderId]
    );
    if (res.affectedRows === 0) throw Object.assign(new Error('Lab order not found.'), { statusCode: 404 });
    return { orderId, status };
  }

  /**
   * Lists prescriptions for pharmacy dispensing.
   *
   * @returns {Promise<Array<Object>>} Prescription summary rows.
   */
  async listPrescriptions() {
    const [rows] = await this.dbPool.execute(
      `SELECT rx.id, rx.status, rx.instructions, rx.created_at,
              p.full_name AS patient_name, d.full_name AS doctor_name,
              COUNT(pi.id) AS item_count
       FROM prescriptions rx
       JOIN users p ON p.id = rx.patient_id
       JOIN users d ON d.id = rx.doctor_id
       LEFT JOIN prescription_items pi ON pi.prescription_id = rx.id
       GROUP BY rx.id
       ORDER BY rx.created_at DESC`
    );
    return rows;
  }

  /**
   * Marks a prescription as dispensed.
   *
   * @param {number} prescriptionId Prescription ID.
   * @returns {Promise<{ prescriptionId: number, status: 'DISPENSED' }>} Updated status.
   */
  async dispensePrescription(prescriptionId) {
    const [res] = await this.dbPool.execute(
      `UPDATE prescriptions SET status = 'DISPENSED' WHERE id = ?`,
      [prescriptionId]
    );
    if (res.affectedRows === 0) {
      throw Object.assign(new Error('Prescription not found.'), { statusCode: 404 });
    }
    return { prescriptionId, status: 'DISPENSED' };
  }

  /**
   * Renders a prescription PDF buffer via Puppeteer.
   *
   * @param {number} prescriptionId Prescription ID.
   * @returns {Promise<Buffer>} PDF buffer.
   */
  async renderPrescriptionPdf(prescriptionId) {
    const [rxRows] = await this.dbPool.execute(
      `SELECT rx.id, rx.instructions, p.full_name AS patient_name, d.full_name AS doctor_name
       FROM prescriptions rx
       JOIN users p ON p.id = rx.patient_id
       JOIN users d ON d.id = rx.doctor_id
       WHERE rx.id = ? LIMIT 1`,
      [prescriptionId]
    );
    const rx = rxRows[0];
    if (!rx) throw Object.assign(new Error('Prescription not found.'), { statusCode: 404 });

    const [items] = await this.dbPool.execute(
      `SELECT drug_name AS drugName, dosage, frequency, duration
       FROM prescription_items WHERE prescription_id = ?`,
      [prescriptionId]
    );

    return this.documentsService.renderPrescriptionPdf({
      prescriptionId: rx.id,
      patientName: rx.patient_name,
      doctorName: rx.doctor_name,
      instructions: rx.instructions,
      items,
    });
  }

  /**
   * Lists recent notifications for monitoring/resend views.
   *
   * @returns {Promise<Array<Object>>} Notification rows.
   */
  async listNotifications() {
    const [rows] = await this.dbPool.execute(
      `SELECT n.id, n.user_id, u.email, u.full_name, n.category, n.channel,
              n.subject, n.body, n.delivery_status, n.is_read, n.created_at
       FROM notifications n
       JOIN users u ON u.id = n.user_id
       ORDER BY n.created_at DESC
       LIMIT 100`
    );
    return rows;
  }

  /**
   * Resends an email notification record.
   *
   * @param {number} notificationId Notification row ID.
   * @returns {Promise<{ notificationId: number, deliveryStatus: string }>} Delivery outcome.
   */
  async resendNotification(notificationId) {
    const [rows] = await this.dbPool.execute(
      `SELECT n.id, n.subject, n.body, u.email, u.full_name
       FROM notifications n
       JOIN users u ON u.id = n.user_id
       WHERE n.id = ? LIMIT 1`,
      [notificationId]
    );
    const row = rows[0];
    if (!row) throw Object.assign(new Error('Notification not found.'), { statusCode: 404 });

    const deliveryStatus = await this.mailerService.sendNotificationEmail({
      notificationId: row.id,
      to: row.email,
      subject: row.subject,
      text: row.body,
      html: `<p>${row.body}</p>`,
    });
    return { notificationId: row.id, deliveryStatus };
  }

  /**
   * Lists audit log entries optionally filtered by severity.
   *
   * @param {string} [severity] Optional severity filter.
   * @returns {Promise<Array<Object>>} Audit log rows.
   */
  async listAuditLogs(severity = '') {
    const params = [];
    let sql = `
      SELECT al.id, al.actor_user_id, u.full_name AS actor_name, al.action,
             al.resource, al.resource_id, al.severity, al.ip_address, al.created_at
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.actor_user_id
      WHERE 1=1
    `;
    if (severity && severity !== 'ALL') {
      sql += ' AND al.severity = ?';
      params.push(severity);
    }
    sql += ' ORDER BY al.created_at DESC LIMIT 200';
    const [rows] = await this.dbPool.execute(sql, params);
    return rows;
  }
}

module.exports = { OperationsService };
