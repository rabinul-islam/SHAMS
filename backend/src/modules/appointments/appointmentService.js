const crypto = require('crypto');
const QRCode = require('qrcode');

/**
 * Manages transactional appointment creation, cancellation, and QR check-in.
 */
class AppointmentService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   * @param {import('../notifications/mailerService').MailerService} mailerService Mailer service.
   */
  constructor(dbPool, mailerService) {
    this.dbPool = dbPool;
    this.mailerService = mailerService;
  }

  /**
   * Creates an appointment under a `SELECT ... FOR UPDATE` lock to prevent double booking.
   *
   * @param {Object} input Booking payload.
   * @param {number} input.patientId Patient user ID.
   * @param {number} input.doctorId Doctor user ID.
   * @param {number} input.departmentId Department ID.
   * @param {number|null} [input.shiftId] Doctor shift ID.
   * @param {string} input.slotStart SQL datetime string (YYYY-MM-DD HH:MM:SS).
   * @param {'OPD'|'FOLLOW_UP'|'WALK_IN'|'TELE'} [input.visitType] Visit type.
   * @param {string} [input.notes] Optional clinical or intake notes.
   * @returns {Promise<Object>} Created appointment, token code, and QR data URL.
   */
  async bookAppointment(input) {
    const {
      patientId,
      doctorId,
      departmentId,
      shiftId = null,
      slotStart,
      visitType = 'OPD',
      notes = null,
    } = input;

    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [conflicts] = await conn.execute(
        `SELECT id
         FROM appointments
         WHERE doctor_id = ?
           AND slot_start = ?
           AND status IN ('SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION')
         FOR UPDATE`,
        [doctorId, slotStart]
      );

      if (conflicts.length > 0) {
        throw Object.assign(new Error('Slot is already reserved.'), { statusCode: 409 });
      }

      const [deptRows] = await conn.execute(
        `SELECT code FROM departments WHERE id = ? LIMIT 1`,
        [departmentId]
      );
      const deptPrefix = deptRows[0]?.code || 'GEN';
      const randomSuffix = crypto.randomInt(100, 999);
      const tokenCode = `${deptPrefix}-${randomSuffix}`;
      const qrPayload = JSON.stringify({ tokenCode, patientId, doctorId, slotStart });

      const [insertRes] = await conn.execute(
        `INSERT INTO appointments
          (patient_id, doctor_id, department_id, shift_id, slot_start, visit_type, status, token_code, qr_payload, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?, ?)`,
        [patientId, doctorId, departmentId, shiftId, slotStart, visitType, tokenCode, qrPayload, notes]
      );

      const [patientRows] = await conn.execute(
        `SELECT full_name, email FROM users WHERE id = ? LIMIT 1`,
        [patientId]
      );
      const patient = patientRows[0];

      const [notifRes] = await conn.execute(
        `INSERT INTO notifications (user_id, category, channel, subject, body, delivery_status)
         VALUES (?, 'APPOINTMENT', 'EMAIL', ?, ?, 'PENDING')`,
        [
          patientId,
          `SHAMS Appointment Confirmed — Token ${tokenCode}`,
          `Your appointment is scheduled for ${slotStart}. Token: ${tokenCode}.`,
        ]
      );

      await conn.commit();

      if (patient?.email) {
        await this.mailerService.sendNotificationEmail({
          notificationId: notifRes.insertId,
          to: patient.email,
          subject: `SHAMS Appointment Confirmed — Token ${tokenCode}`,
          text: `Hello ${patient.full_name}, your appointment is set for ${slotStart}. Token: ${tokenCode}.`,
          html: `<p>Hello <strong>${patient.full_name}</strong>,</p><p>Your appointment is confirmed for <strong>${slotStart}</strong>.</p><p>Queue Token: <code>${tokenCode}</code></p>`,
        });
      }

      const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 220, margin: 2 });
      return {
        appointmentId: insertRes.insertId,
        tokenCode,
        status: 'SCHEDULED',
        qrPayload,
        qrDataUrl,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Checks in a patient via QR payload or token code and enqueues them in `queue_entries`.
   *
   * @param {string} rawPayload QR JSON string or plain token code.
   * @returns {Promise<Object>} Queue entry details.
   */
  async checkInByQrOrToken(rawPayload) {
    let tokenCode = rawPayload.trim();
    try {
      const parsed = JSON.parse(rawPayload);
      if (parsed?.tokenCode) tokenCode = String(parsed.tokenCode);
    } catch {
      // Plain token string is valid.
    }

    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT id, department_id, doctor_id, token_code, status
         FROM appointments
         WHERE token_code = ?
         FOR UPDATE`,
        [tokenCode]
      );

      const appt = rows[0];
      if (!appt) {
        throw Object.assign(new Error('Appointment token not found.'), { statusCode: 404 });
      }
      if (appt.status === 'CANCELLED' || appt.status === 'COMPLETED') {
        throw Object.assign(new Error(`Cannot check in appointment in ${appt.status} state.`), {
          statusCode: 409,
        });
      }

      await conn.execute(
        `UPDATE appointments SET status = 'CHECKED_IN' WHERE id = ?`,
        [appt.id]
      );

      await conn.execute(
        `INSERT INTO queue_entries (appointment_id, department_id, doctor_id, token_code, state)
         VALUES (?, ?, ?, ?, 'WAITING')
         ON DUPLICATE KEY UPDATE state = IF(state = 'DONE', state, 'WAITING')`,
        [appt.id, appt.department_id, appt.doctor_id, appt.token_code]
      );

      await conn.commit();
      return { appointmentId: appt.id, tokenCode: appt.token_code, queueState: 'WAITING' };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}

module.exports = { AppointmentService };
