const nodemailer = require('nodemailer');

/**
 * Dispatches transactional hospital notifications via Nodemailer and persists delivery state.
 */
class MailerService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   */
  constructor(dbPool) {
    this.dbPool = dbPool;
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.ethereal.email',
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  }

  /**
   * Sends an email notification and updates the `notifications` table status.
   *
   * @param {Object} params Notification parameters.
   * @param {number} params.notificationId Row ID in `notifications`.
   * @param {string} params.to Recipient email address.
   * @param {string} params.subject Email subject line.
   * @param {string} params.text Plain-text fallback body.
   * @param {string} params.html HTML email body.
   * @returns {Promise<'DELIVERED'|'FAILED'>} Final delivery status.
   */
  async sendNotificationEmail({ notificationId, to, subject, text, html }) {
    try {
      await this.transporter.sendMail({
        from: process.env.MAIL_FROM || '"SHAMS Hospital" <no-reply@shams.local>',
        to,
        subject,
        text,
        html,
      });

      await this.dbPool.execute(
        `UPDATE notifications SET delivery_status = 'DELIVERED' WHERE id = ?`,
        [notificationId]
      );
      return 'DELIVERED';
    } catch {
      await this.dbPool.execute(
        `UPDATE notifications SET delivery_status = 'FAILED' WHERE id = ?`,
        [notificationId]
      );
      return 'FAILED';
    }
  }
}

module.exports = { MailerService };
