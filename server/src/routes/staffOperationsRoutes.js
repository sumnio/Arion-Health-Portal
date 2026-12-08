import { Router } from 'express';
import { createStaffOperationsController } from '../controllers/staffOperationsController.js';
import { createRequireAuth } from '../middleware/authenticate.js';
import { requireActiveUser, requirePermission, requireRole } from '../middleware/authorization.js';
import { PERMISSIONS } from '../services/authorizationPolicy.js';

export function createStaffOperationsRouter({ authModule, staffOperationsModule, rateLimiters }) {
  const router = Router();
  const controller = createStaffOperationsController(staffOperationsModule);
  router.use(
    createRequireAuth({ tokens: authModule.tokens, service: authModule.service }),
    requireActiveUser,
    requireRole('staff'),
    requirePermission(PERMISSIONS.STAFF_OPERATIONS),
  );
  router.get('/appointments', controller.appointments);
  router.get('/appointments/history', controller.appointmentHistory);
  router.get('/doctors', controller.doctors);
  router.get('/patients', controller.patients);
  router.get('/portal-invitations', controller.portalInvitations);
  router.post('/patients/walk-in/duplicate-check', controller.walkInDuplicateReview);
  router.get('/patients/:patientId', controller.patient);
  router.post('/patients/walk-in', controller.registerWalkIn);
  router.post('/patients/:patientId/walk-in-appointments', controller.createWalkInAppointment);
  router.post('/patients/:patientId/portal-invitation', rateLimiters.portalInvitationRateLimiter, controller.resendPortalInvitation);
  router.post('/portal-invitations/:patientId/action', rateLimiters.portalInvitationRateLimiter, controller.portalInvitationAction);
  router.get('/patients/:patientId/record-summary', controller.recordSummary);
  router.patch('/appointments/:appointmentId/check-in', controller.checkIn);
  router.patch('/appointments/:appointmentId/priority', controller.priority);
  router.get('/appointments/:appointmentId/priority-history', controller.priorityHistory);
  router.patch('/appointments/:appointmentId/no-show', controller.noShow);
  router.patch('/appointments/:appointmentId/cancel', controller.cancel);
  router.get('/queue', controller.queue);
  return router;
}
