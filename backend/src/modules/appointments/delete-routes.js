const express = require('express');
const { authenticateJwt, requireRoles } = require('../../middleware/authGuard');

/**
 * Builds appointment and queue routes wired to their service instances.
 *
 * @param {Object} deps Service dependencies.
 * @param {import('./appointmentService').AppointmentService} deps.appointmentService
 * @param {import('../queues/queueService').QueueService} deps.queueService
 * @returns {express.Router} Configured Express router.
 */
function createAppointmentRouter({ appointmentService, queueService }) {
  const router = express.Router();

  router.post('/appointments', authenticateJwt, async (req, res, next) => {
    try {
      const patientId = req.user.role === 'PATIENT' ? req.user.sub : Number(req.body.patientId);
      const result = await appointmentService.bookAppointment({ ...req.body, patientId });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/appointments/check-in',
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

  router.patch(
    '/queues/:queueEntryId/state',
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

  return router;
}

module.exports = { createAppointmentRouter };
