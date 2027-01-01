const express = require('express');
const { authenticateJwt, requireRoles } = require('../../middleware/authGuard');

/**
 * Registers remaining SHAMS endpoints for registration, directory, RBAC,
 * operational screens, audit logs, and prescription PDF export.
 *
 * @param {Object} deps Service dependencies.
 * @param {import('../auth/directoryService').DirectoryService} deps.directoryService
 * @param {import('./operationsService').OperationsService} deps.operationsService
 * @returns {express.Router} Express router.
 */
function createOperationsRouter({ directoryService, operationsService }) {
  const router = express.Router();

  // Public registration & directory
  router.post('/auth/register', async (req, res, next) => {
    try {
      const { fullName, email, password, phone } = req.body || {};
      if (!fullName || !email || !password) {
        throw Object.assign(new Error('fullName, email, and password are required.'), {
          statusCode: 400,
        });
      }
      const created = await directoryService.registerPatient({ fullName, email, password, phone });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.get('/directory', async (req, res, next) => {
    try {
      const data = await directoryService.listDepartmentsAndDoctors({
        search: String(req.query.search || ''),
        departmentId: req.query.departmentId ? Number(req.query.departmentId) : null,
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  // Admin RBAC & Audit Logs
  router.get('/admin/users', authenticateJwt, requireRoles('ADMIN'), async (_req, res, next) => {
    try {
      res.json(await directoryService.listUsers());
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/admin/users/:userId/status',
    authenticateJwt,
    requireRoles('ADMIN'),
    async (req, res, next) => {
      try {
        const result = await directoryService.setUserActive(
          Number(req.params.userId),
          Boolean(req.body.isActive),
          req.user.sub
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/admin/audit-logs', authenticateJwt, requireRoles('ADMIN'), async (req, res, next) => {
    try {
      res.json(await operationsService.listAuditLogs(String(req.query.severity || 'ALL')));
    } catch (err) {
      next(err);
    }
  });

  // Beds (Clerk + Admin)
  router.get('/beds', authenticateJwt, requireRoles('CLERK', 'ADMIN'), async (req, res, next) => {
    try {
      res.json(
        await operationsService.listBeds({
          ward: String(req.query.ward || ''),
          status: String(req.query.status || ''),
        })
      );
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/beds/:bedId',
    authenticateJwt,
    requireRoles('CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        res.json(await operationsService.updateBedAssignment(Number(req.params.bedId), req.body));
      } catch (err) {
        next(err);
      }
    }
  );

  // Laboratory (Doctor + Clerk + Admin)
  router.get(
    '/laboratory',
    authenticateJwt,
    requireRoles('DOCTOR', 'CLERK', 'ADMIN'),
    async (_req, res, next) => {
      try {
        res.json(await operationsService.listLabOrders());
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/laboratory',
    authenticateJwt,
    requireRoles('DOCTOR', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const created = await operationsService.createLabOrder({
          ...req.body,
          orderedBy: req.user.sub,
        });
        res.status(201).json(created);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/laboratory/:orderId',
    authenticateJwt,
    requireRoles('CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        res.json(await operationsService.updateLabOrder(Number(req.params.orderId), req.body));
      } catch (err) {
        next(err);
      }
    }
  );

  // Pharmacy & Prescription PDF
  router.get(
    '/pharmacy/prescriptions',
    authenticateJwt,
    requireRoles('DOCTOR', 'CLERK', 'ADMIN'),
    async (_req, res, next) => {
      try {
        res.json(await operationsService.listPrescriptions());
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/pharmacy/prescriptions/:prescriptionId/dispense',
    authenticateJwt,
    requireRoles('CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        res.json(
          await operationsService.dispensePrescription(Number(req.params.prescriptionId))
        );
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/emr/prescriptions/:prescriptionId/pdf',
    authenticateJwt,
    requireRoles('PATIENT', 'DOCTOR', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const pdf = await operationsService.renderPrescriptionPdf(
          Number(req.params.prescriptionId)
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="prescription-${req.params.prescriptionId}.pdf"`
        );
        res.send(pdf);
      } catch (err) {
        next(err);
      }
    }
  );

  // Notifications (Clerk + Admin)
  router.get(
    '/notifications',
    authenticateJwt,
    requireRoles('CLERK', 'ADMIN'),
    async (_req, res, next) => {
      try {
        res.json(await operationsService.listNotifications());
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/notifications/:notificationId/resend',
    authenticateJwt,
    requireRoles('CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        res.json(await operationsService.resendNotification(Number(req.params.notificationId)));
      } catch (err) {
        next(err);
      }
    }
  );

  // Appointments list & cancellation
  router.get(
    '/appointments',
    authenticateJwt,
    requireRoles('PATIENT', 'DOCTOR', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const requestedPatientId = req.query.patientId ? Number(req.query.patientId) : null;
        const params = [];
        let sql = `
          SELECT a.id, a.slot_start, a.visit_type, a.status, a.token_code,
                 d.full_name AS doctor_name, dept.name AS department_name
          FROM appointments a
          JOIN users d ON d.id = a.doctor_id
          LEFT JOIN departments dept ON dept.id = a.department_id
          WHERE 1=1
        `;

        if (req.user.role === 'PATIENT') {
          sql += ' AND a.patient_id = ?';
          params.push(req.user.sub);
        } else if (requestedPatientId) {
          sql += ' AND a.patient_id = ?';
          params.push(requestedPatientId);
        }

        sql += ' ORDER BY a.slot_start DESC';
        const [rows] = await operationsService.dbPool.execute(sql, params);
        res.json(rows);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    '/appointments/:appointmentId/cancel',
    authenticateJwt,
    requireRoles('PATIENT', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const appointmentId = Number(req.params.appointmentId);
        const whereClause =
          req.user.role === 'PATIENT'
            ? 'id = ? AND patient_id = ?'
            : 'id = ?';
        const params =
          req.user.role === 'PATIENT'
            ? [appointmentId, req.user.sub]
            : [appointmentId];

        const [result] = await operationsService.dbPool.execute(
          `UPDATE appointments
           SET status = 'CANCELLED'
           WHERE ${whereClause} AND status = 'SCHEDULED'`,
          params
        );

        if (result.affectedRows === 0) {
          throw Object.assign(
            new Error('Appointment not found or cannot be cancelled.'),
            { statusCode: 404 }
          );
        }

        res.json({ appointmentId, status: 'CANCELLED' });
      } catch (err) {
        next(err);
      }
    }
  );

  // OPD Queue list & state machine transitions
  router.get(
      '/queues',
      authenticateJwt,
      requireRoles('PATIENT', 'DOCTOR', 'CLERK', 'ADMIN'),
      async (req, res, next) => {
        try {
          const params = [];
          let sql = `
            SELECT q.id, q.appointment_id, q.token_code, q.id AS queue_number, q.state,
                  a.patient_id, p.full_name AS patient_name
            FROM queue_entries q
            JOIN appointments a ON a.id = q.appointment_id
            JOIN users p ON p.id = a.patient_id
            WHERE 1=1
          `;

          if (req.user.role === 'PATIENT') {
            sql += ' AND a.patient_id = ?';
            params.push(req.user.sub);
          } else if (req.query.doctorId) {
            sql += ' AND a.doctor_id = ?';
            params.push(Number(req.query.doctorId));
          }

          sql += ' ORDER BY q.id ASC';
          const [rows] = await operationsService.dbPool.execute(sql, params);
          res.json(rows);
        } catch (err) {
          next(err);
        }
      }
    );

  router.patch(
    '/queues/:queueId/state',
    authenticateJwt,
    requireRoles('DOCTOR', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const queueId = Number(req.params.queueId);
        const nextState = String(req.body?.state || '').toUpperCase();
        const allowed = new Set([
          'WAITING',
          'CALLED',
          'IN_CONSULTATION',
          'COMPLETED',
          'NO_SHOW',
        ]);

        if (!allowed.has(nextState)) {
          throw Object.assign(new Error('Invalid queue state.'), { statusCode: 400 });
        }

        const [result] = await operationsService.dbPool.execute(
          'UPDATE queue_entries SET state = ? WHERE id = ?',
          [nextState, queueId]
        );

        if (result.affectedRows === 0) {
          throw Object.assign(new Error('Queue entry not found.'), { statusCode: 404 });
        }

        res.json({ queueId, state: nextState });
      } catch (err) {
        next(err);
      }
    }
  );

  // Patient EMR history + latest/matching prescription ID
  router.get(
    '/emr/patients/:patientId',
    authenticateJwt,
    requireRoles('PATIENT', 'DOCTOR', 'CLERK', 'ADMIN'),
    async (req, res, next) => {
      try {
        const targetPatientId = Number(req.params.patientId);
        if (req.user.role === 'PATIENT' && req.user.sub !== targetPatientId) {
          throw Object.assign(new Error('Forbidden.'), { statusCode: 403 });
        }

        const [rows] = await operationsService.dbPool.execute(
          `SELECT m.id,
                  m.diagnosis,
                  NULL AS consultation_notes,
                  m.created_at,
                  d.full_name AS doctor_name,
                  (
                    SELECT p.id
                    FROM prescriptions p
                    WHERE p.patient_id = m.patient_id
                      AND p.doctor_id = m.doctor_id
                    ORDER BY p.id DESC
                    LIMIT 1
                  ) AS prescription_id
          FROM medical_records m
          JOIN users d ON d.id = m.doctor_id
          WHERE m.patient_id = ?
          ORDER BY m.created_at DESC`,
          [targetPatientId]
        );

        res.json(rows);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

module.exports = { createOperationsRouter };
