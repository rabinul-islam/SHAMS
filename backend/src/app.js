const express = require('express');
const cors = require('cors');
const { authenticateJwt, requireRoles } = require('./middleware/authGuard');
const { errorHandler } = require('./middleware/errorHandler');

const { AuthService } = require('./modules/auth/authService');
const { MailerService } = require('./modules/notifications/mailerService');
const { AppointmentService } = require('./modules/appointments/appointmentService');
const { QueueService } = require('./modules/queues/queueService');
const { EmrService } = require('./modules/emr/emrService');
const { DocumentsService } = require('./modules/documents/documentsService');
const { BillingService } = require('./modules/billing/billingService');
const { AnalyticsService } = require('./modules/analytics/analyticsService');
const { DirectoryService } = require('./modules/auth/directoryService');
const { OperationsService } = require('./modules/operations/operationsService');
const { createOperationsRouter } = require('./modules/operations/operationsRoutes');
const { createProfileRoutes } = require('./modules/profile/profileRoutes');

/**
 * Creates and configures the Express application with all SHAMS routes and middleware.
 *
 * @param {import('mysql2/promise').Pool} dbPool Initialized MySQL InnoDB connection pool.
 * @returns {import('express').Express} Configured Express app instance.
 */
function createApp(dbPool) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Instantiate core services
  const authService = new AuthService(dbPool);
  const mailerService = new MailerService(dbPool);
  const appointmentService = new AppointmentService(dbPool, mailerService);
  const queueService = new QueueService(dbPool);
  const emrService = new EmrService(dbPool);
  const documentsService = new DocumentsService();
  const billingService = new BillingService(dbPool, documentsService);
  const analyticsService = new AnalyticsService(dbPool);
  const directoryService = new DirectoryService(dbPool);
  const operationsService = new OperationsService(dbPool, mailerService, documentsService);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'shams-api', timestamp: new Date().toISOString() });
  });

  // Auth routes
  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        throw Object.assign(new Error('Email and password are required.'), { statusCode: 400 });
      }
      const result = await authService.login({
        email,
        password,
        ipAddress: req.ip || '0.0.0.0',
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Appointments & QR Check-in
  app.post('/api/appointments', authenticateJwt, async (req, res, next) => {
    try {
      const patientId = req.user.role === 'PATIENT' ? req.user.sub : Number(req.body.patientId);
      const result = await appointmentService.bookAppointment({ ...req.body, patientId });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/appointments/my', authenticateJwt, async (req, res, next) => {
    try {
      const requestedPatientId = req.query.patientId ? Number(req.query.patientId) : req.user.sub;
      const patientId = req.user.role === 'PATIENT' ? req.user.sub : requestedPatientId;

      if (!Number.isInteger(patientId) || patientId <= 0) {
        return res.status(400).json({ message: 'Invalid patientId.' });
      }

      const [rows] = await dbPool.execute(
        `SELECT
           a.id,
           a.patient_id,
           a.doctor_id,
           u.full_name AS doctor_name,
           dp.specialty,
           a.department_id,
           d.name AS department_name,
           a.shift_id,
           DATE_FORMAT(a.slot_start, '%Y-%m-%d %H:%i:%s') AS slot_start,
           a.visit_type,
           a.status,
           a.token_code,
           a.qr_payload,
           a.notes,
           dp.consultation_fee
         FROM appointments a
         LEFT JOIN users u ON u.id = a.doctor_id
         LEFT JOIN departments d ON d.id = a.department_id
         LEFT JOIN doctor_profiles dp ON dp.user_id = a.doctor_id
         WHERE a.patient_id = ?
         ORDER BY a.slot_start DESC`,
        [patientId]
      );

      res.json({ appointments: rows });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/appointments/:id/cancel', authenticateJwt, async (req, res, next) => {
    try {
      const apptId = Number(req.params.id);
      if (!Number.isInteger(apptId) || apptId <= 0) {
        return res.status(400).json({ message: 'Invalid appointment id.' });
      }

      const [rows] = await dbPool.execute(
        `SELECT id, patient_id, status FROM appointments WHERE id = ? LIMIT 1`,
        [apptId]
      );
      const appt = rows[0];
      if (!appt) {
        return res.status(404).json({ message: 'Appointment not found.' });
      }
      if (req.user.role === 'PATIENT' && Number(appt.patient_id) !== Number(req.user.sub)) {
        return res.status(403).json({ message: 'Forbidden.' });
      }
      if (appt.status !== 'SCHEDULED') {
        return res.status(409).json({ message: `Cannot cancel appointment in ${appt.status} state.` });
      }

      await dbPool.execute(
        `UPDATE appointments SET status = 'CANCELLED' WHERE id = ?`,
        [apptId]
      );
      res.json({ id: apptId, status: 'CANCELLED' });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/appointments/check-in',
    authenticateJwt,
    requireRoles('CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const result = await appointmentService.checkInByQrOrToken(req.body.payload || '');
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Queue state transitions
  app.patch(
    '/api/queues/:queueEntryId/state',
    authenticateJwt,
    requireRoles('DOCTOR', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const result = await queueService.transitionState(
          Number(req.params.queueEntryId),
          req.body.state
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // EMR & Prescriptions
  app.post(
    '/api/emr/encounters',
    authenticateJwt,
    requireRoles('DOCTOR', 'ADMIN'),
    async (req, res, next) => {
      try {
        const result = await emrService.createEncounterRecord({
          ...req.body,
          doctorId: req.user.role === 'DOCTOR' ? req.user.sub : Number(req.body.doctorId),
        });
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Billing & Puppeteer PDF export
  app.patch(
    '/api/billing/invoices/:invoiceId/pay',
    authenticateJwt,
    requireRoles('CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const result = await billingService.markPaid(Number(req.params.invoiceId), req.user.sub);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.get(
    '/api/billing/invoices/:invoiceId/pdf',
    authenticateJwt,
    requireRoles('PATIENT', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const { invoiceNo, pdfBuffer } = await billingService.generateInvoicePdf(
          Number(req.params.invoiceId)
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="invoice-${invoiceNo}.pdf"`);
        res.send(pdfBuffer);
      } catch (err) {
        next(err);
      }
    }
  );

  // Admin analytics (Chart.js ready)
  app.get(
    '/api/analytics/admin',
    authenticateJwt,
    requireRoles('ADMIN'),
    async (_req, res, next) => {
      try {
        const data = await analyticsService.getAdminDashboardSeries();
        res.json(data);
      } catch (err) {
        next(err);
      }
    }
  );

  app.use('/api', createOperationsRouter({ directoryService, operationsService }));
    app.use('/api', createProfileRoutes(dbPool, authenticateJwt));

    // Fallback 404 (must be AFTER all routes)
    app.use((req, res) => {
      res.status(404).json({
        error: true,
        statusCode: 404,
        message: `Route not found: ${req.originalUrl}`,
      });
    });


  // Centralized error handler
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
