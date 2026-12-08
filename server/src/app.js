import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { healthRouter } from './routes/healthRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createAuthorizationProbeRouter } from './routes/authorizationProbeRoutes.js';
import { createPatientRouter } from './routes/patientRoutes.js';
import { createStaffAppointmentRouter } from './routes/staffAppointmentRoutes.js';
import { createDoctorAvailabilityRouter } from './routes/doctorAvailabilityRoutes.js';
import { createAuthModule } from './services/authModule.js';
import { createPortalInvitationModule } from './services/portalInvitationModule.js';
import { createPortalInvitationRouter } from './routes/portalInvitationRoutes.js';
import { createPatientAppointmentModule } from './services/patientAppointmentModule.js';
import { createSchedulingModule } from './services/schedulingModule.js';
import { createDoctorUnavailabilityService } from './services/doctorUnavailabilityService.js';
import { appointmentRepository } from './repositories/appointmentRepository.js';
import { createClinicalModule } from './services/clinicalModule.js';
import { createDoctorClinicalRouter } from './routes/doctorClinicalRoutes.js';
import { createPatientClinicalRouter } from './routes/patientClinicalRoutes.js';
import { createStaffOperationsRouter } from './routes/staffOperationsRoutes.js';
import { createStaffSchedulingRouter } from './routes/staffSchedulingRoutes.js';
import { createStaffOperationsModule } from './services/staffOperationsModule.js';
import { createAdminAccountModule } from './services/adminAccountModule.js';
import { createAdminAccountRouter } from './routes/adminAccountRoutes.js';
import { createAnalyticsModule } from './services/analyticsModule.js';
import { createAnalyticsRouter } from './routes/analyticsRoutes.js';
import { createNotificationModule } from './services/notificationModule.js';
import { createAssistantModule } from './services/assistantModule.js';
import { createPublicAssistantModule } from './services/publicAssistantModule.js';
import { createPublicAssistantRouter } from './routes/publicAssistantRoutes.js';
import { createSupportingDocumentModule } from './services/supportingDocumentModule.js';
import { createPwdVerificationModule } from './services/pwdVerificationModule.js';
import { createStaffPwdVerificationRouter } from './routes/staffPwdVerificationRoutes.js';
import { createDoctorSignatureModule } from './services/doctorSignatureModule.js';
import { createDoctorSignatureRouter } from './routes/doctorSignatureRoutes.js';
import { createSmsModule } from './services/smsModule.js';
import { createInternalSmsReminderRouter } from './routes/internalSmsReminderRoutes.js';
import { createNotificationRouter } from './routes/notificationRoutes.js';
import { createE2eEmailCaptureRouter } from './routes/e2eEmailCaptureRoutes.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createRateLimiters, RATE_LIMIT_DEFAULTS } from './middleware/rateLimiters.js';
import { parseCorsOrigins } from './config/env.js';
import { ASSISTANT_AI_DEFAULTS } from './config/assistantAiConfig.js';
import { attachSecurityLogger, createSecurityLogger, securityLogger as defaultSecurityLogger } from './services/securityLogger.js';
import { createAuditLogModule } from './services/auditLogModule.js';
import { createAdminAuditLogRouter } from './routes/adminAuditLogRoutes.js';
import { createAddressRouter } from './routes/addressRoutes.js';

export function corsOptions(origins) {
  const allowed = new Set(origins);
  return {
    origin(requestOrigin, callback) {
      // Requests without Origin are intentionally allowed for health checks,
      // API tools, and server-to-server calls. Browser origins must be listed.
      if (!requestOrigin || allowed.has(requestOrigin)) return callback(null, true);
      return callback(Object.assign(new Error('Origin is not allowed by CORS.'), { status: 403, code: 'CORS_DENIED' }));
    },
    credentials: true,
  };
}

export const JSON_BODY_LIMIT = '100kb';

function securityHeadersOptions(nodeEnv) {
  // Local development uses plain HTTP. Production keeps Helmet's HSTS default
  // and must be served through an HTTPS-aware deployment/proxy.
  return nodeEnv === 'production' ? {} : { strictTransportSecurity: false };
}

export function createApp(
  {
    corsOrigin = 'http://127.0.0.1:5173',
    corsOrigins,
    nodeEnv = 'development',
    authSecret = '',
    mfaEncryptionKey = '',
    accountTokenHmacSecret = '',
    emailProvider = 'fake',
    resendApiKey = '',
    emailFrom = '',
    appBaseUrl = 'http://127.0.0.1:5173',
    e2eEmailCaptureKey = '',
    uatEmailCaptureKey = '',
    enableAuthorizationProbes = false,
    clinicTimeZone = 'Asia/Manila',
    clinicOpenTime = '',
    clinicCloseTime = '',
    clinicName = 'Arion Health Clinic',
    clinicLocation = 'Clinic location not configured',
    certificateIssuanceEnabled = true,
    loginRateLimitWindowMs = RATE_LIMIT_DEFAULTS.loginWindowMs,
    loginRateLimitMax = RATE_LIMIT_DEFAULTS.loginMax,
    registerRateLimitWindowMs = RATE_LIMIT_DEFAULTS.registerWindowMs,
    registerRateLimitMax = RATE_LIMIT_DEFAULTS.registerMax,
    adminProvisionRateLimitWindowMs = RATE_LIMIT_DEFAULTS.adminProvisionWindowMs,
    adminProvisionRateLimitMax = RATE_LIMIT_DEFAULTS.adminProvisionMax,
    mfaVerifyRateLimitWindowMs = RATE_LIMIT_DEFAULTS.mfaVerifyWindowMs,
    mfaVerifyRateLimitMax = RATE_LIMIT_DEFAULTS.mfaVerifyMax,
    verificationAttemptRateLimitWindowMs = RATE_LIMIT_DEFAULTS.verificationAttemptWindowMs,
    verificationAttemptRateLimitMax = RATE_LIMIT_DEFAULTS.verificationAttemptMax,
    verificationResendRateLimitWindowMs = RATE_LIMIT_DEFAULTS.verificationResendWindowMs,
    verificationResendRateLimitMax = RATE_LIMIT_DEFAULTS.verificationResendMax,
    forgotPasswordRateLimitWindowMs = RATE_LIMIT_DEFAULTS.forgotPasswordWindowMs,
    forgotPasswordRateLimitMax = RATE_LIMIT_DEFAULTS.forgotPasswordMax,
    passwordResetRateLimitWindowMs = RATE_LIMIT_DEFAULTS.passwordResetWindowMs,
    passwordResetRateLimitMax = RATE_LIMIT_DEFAULTS.passwordResetMax,
    assistantMaxMessageLength = 800,
    assistantRateLimitWindowMs = RATE_LIMIT_DEFAULTS.assistantWindowMs,
    assistantRateLimitMax = RATE_LIMIT_DEFAULTS.assistantMax,
    publicAssistantRateLimitWindowMs = RATE_LIMIT_DEFAULTS.publicAssistantWindowMs,
    publicAssistantRateLimitMax = RATE_LIMIT_DEFAULTS.publicAssistantMax,
    aiExternalEnabled = ASSISTANT_AI_DEFAULTS.enabled,
    aiProvider = ASSISTANT_AI_DEFAULTS.provider,
    openAiApiKey = '',
    openAiModel = ASSISTANT_AI_DEFAULTS.model,
    aiProviderTimeoutMs = ASSISTANT_AI_DEFAULTS.timeoutMs,
    aiMaxOutputTokens = ASSISTANT_AI_DEFAULTS.maxOutputTokens,
    smsEnabled = false,
    smsProvider = 'unisms',
    uniSmsApiKey = '',
    uniSmsSenderId = '',
    cronReminderSecret = '',
    smsProviderTimeoutMs = 5_000,
    smsSchedulerRateLimitWindowMs = RATE_LIMIT_DEFAULTS.smsSchedulerWindowMs,
    smsSchedulerRateLimitMax = RATE_LIMIT_DEFAULTS.smsSchedulerMax,
    smsStaleProcessingMs = 10 * 60 * 1000,
  } = {},
  dependencies = {},
) {
  const trustedOrigins = corsOrigins ?? parseCorsOrigins(corsOrigin, nodeEnv);
  const securityLogger = dependencies.securityLogger ??
    (nodeEnv === 'test' ? createSecurityLogger({ write() {} }) : defaultSecurityLogger);
  const app = express();
  app.disable('x-powered-by');
  if (nodeEnv === 'production') app.set('trust proxy', 1);
  app.use(helmet(securityHeadersOptions(nodeEnv)));
  app.use(cors(corsOptions(trustedOrigins)));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(cookieParser());
  app.use(attachSecurityLogger(securityLogger));
  const defaultRateLimiters = createRateLimiters({
    loginWindowMs: loginRateLimitWindowMs,
    loginMax: loginRateLimitMax,
    registerWindowMs: registerRateLimitWindowMs,
    registerMax: registerRateLimitMax,
    adminProvisionWindowMs: adminProvisionRateLimitWindowMs,
    adminProvisionMax: adminProvisionRateLimitMax,
    mfaVerifyWindowMs: mfaVerifyRateLimitWindowMs,
    mfaVerifyMax: mfaVerifyRateLimitMax,
    verificationAttemptWindowMs: verificationAttemptRateLimitWindowMs,
    verificationAttemptMax: verificationAttemptRateLimitMax,
    verificationResendWindowMs: verificationResendRateLimitWindowMs,
    verificationResendMax: verificationResendRateLimitMax,
    forgotPasswordWindowMs: forgotPasswordRateLimitWindowMs,
    forgotPasswordMax: forgotPasswordRateLimitMax,
    passwordResetWindowMs: passwordResetRateLimitWindowMs,
    passwordResetMax: passwordResetRateLimitMax,
    assistantWindowMs: assistantRateLimitWindowMs,
    assistantMax: assistantRateLimitMax,
    publicAssistantWindowMs: publicAssistantRateLimitWindowMs,
    publicAssistantMax: publicAssistantRateLimitMax,
    smsSchedulerWindowMs: smsSchedulerRateLimitWindowMs,
    smsSchedulerMax: smsSchedulerRateLimitMax,
    securityLogger,
    storeFactory: dependencies.rateLimitStoreFactory,
  });
  const rateLimiters = { ...defaultRateLimiters, ...(dependencies.rateLimiters ?? {}) };
  const authModule = dependencies.authModule ?? createAuthModule({
    authSecret,
    mfaEncryptionKey,
    accountTokenHmacSecret: accountTokenHmacSecret || (
      nodeEnv === 'development' ? 'local-development-account-token-secret' : ''
    ),
    emailProvider,
    resendApiKey,
    emailFrom,
    appBaseUrl,
    nodeEnv,
  });
  const auditLogModule = dependencies.auditLogModule ?? createAuditLogModule({ logger: console });
  app.use((request, _response, next) => {
    request.auditLogService = auditLogModule.auditLogService;
    next();
  });
  const schedulingModule = dependencies.schedulingModule ?? createSchedulingModule({
    clinic: {
      timeZone: clinicTimeZone,
      openTime: clinicOpenTime,
      closeTime: clinicCloseTime,
      name: clinicName,
      location: clinicLocation,
    },
  });
  const portalInvitationModule = dependencies.portalInvitationModule ?? createPortalInvitationModule({ tokens: authModule.accountTokens, email: authModule.emailService });
  const notificationModule = dependencies.notificationModule ?? createNotificationModule({ logger: securityLogger });
  const notificationTriggers = dependencies.notificationTriggers ?? notificationModule.notificationTriggerService;
  const smsModule = dependencies.smsModule ?? createSmsModule({
    smsEnabled,
    smsProvider,
    uniSmsApiKey,
    uniSmsSenderId,
    smsProviderTimeoutMs,
    clinicTimeZone,
    staleProcessingMs: smsStaleProcessingMs,
    logger: securityLogger,
  });
  const patientAppointmentModule =
    dependencies.patientAppointmentModule ?? createPatientAppointmentModule({
      bookingAvailabilityService: schedulingModule.bookingAvailabilityService,
      notificationTriggers,
      smsReminders: smsModule.smsReminderService,
      email: authModule.emailService,
      clinicTimeZone,
      rescheduleSuggestionService: schedulingModule.rescheduleSuggestionService,
    });
  const doctorSignatureModule = dependencies.doctorSignatureModule ?? createDoctorSignatureModule({ logger: securityLogger });
  const clinicalModule = dependencies.clinicalModule ?? createClinicalModule({
    clinic: schedulingModule.clinic,
    notificationTriggers,
    smsReminders: smsModule.smsReminderService,
    doctorSignatureService: doctorSignatureModule.doctorSignatureService,
    certificateIssuanceEnabled,
  });
  const staffOperationsModule = dependencies.staffOperationsModule ?? createStaffOperationsModule({ clinic: schedulingModule.clinic, bookingAvailabilityService: schedulingModule.bookingAvailabilityService, notificationTriggers, smsReminders: smsModule.smsReminderService, portalInvitations: portalInvitationModule.portalInvitationService });
  const doctorUnavailabilityService = dependencies.doctorUnavailabilityService ?? (
    dependencies.schedulingModule ? null : createDoctorUnavailabilityService({
      repository: appointmentRepository,
      suggestionService: schedulingModule.rescheduleSuggestionService,
      appointmentService: patientAppointmentModule.appointmentService,
      notificationTriggers,
      smsReminders: smsModule.smsReminderService,
      email: authModule.emailService,
    })
  );
  const staffSchedulingModule = { ...schedulingModule, doctorUnavailabilityService };
  const adminAccountModule = dependencies.adminAccountModule ?? createAdminAccountModule();
  const analyticsModule = dependencies.analyticsModule ?? createAnalyticsModule({ clinic: schedulingModule.clinic });
  const assistantModule = dependencies.assistantModule ?? createAssistantModule({
    maxMessageLength: assistantMaxMessageLength,
    appointmentService: patientAppointmentModule.appointmentService,
    notificationService: notificationModule.notificationService,
    clinicTimeZone,
    aiExternalEnabled,
    aiProvider,
    openAiApiKey,
    openAiModel,
    aiProviderTimeoutMs,
    aiMaxOutputTokens,
  });
  const publicAssistantModule = dependencies.publicAssistantModule ?? createPublicAssistantModule({
    maxMessageLength: assistantMaxMessageLength,
    aiExternalEnabled,
    aiProvider,
    openAiApiKey,
    openAiModel,
    aiProviderTimeoutMs,
    aiMaxOutputTokens,
  });
  const supportingDocumentModule = dependencies.supportingDocumentModule ?? createSupportingDocumentModule();
  const pwdVerificationModule = dependencies.pwdVerificationModule ?? createPwdVerificationModule({ notificationTriggers });
  app.use('/api/health', healthRouter);
  app.use('/api/address', createAddressRouter());
  app.use('/api/internal/sms-reminders', createInternalSmsReminderRouter({
    smsModule,
    cronReminderSecret,
    rateLimiters,
  }));
  app.use('/api/public/assistant', createPublicAssistantRouter({ publicAssistantModule, rateLimiters }));
  const emailCaptureKey = nodeEnv === 'test' ? e2eEmailCaptureKey : nodeEnv === 'development' ? uatEmailCaptureKey : '';
  if (
    emailCaptureKey &&
    authModule.emailProvider?.name === 'fake' &&
    Array.isArray(authModule.emailProvider.deliveries)
  ) {
    app.use('/api/e2e/email-capture', createE2eEmailCaptureRouter({
      provider: authModule.emailProvider,
      captureKey: emailCaptureKey,
    }));
  }
  app.use('/api/auth', createAuthRouter({ ...authModule, nodeEnv, rateLimiters }));
  app.use('/api/auth/portal-invitations', createPortalInvitationRouter({ portalInvitationModule, rateLimiters }));
  app.use('/api/doctor', createDoctorAvailabilityRouter({ authModule, schedulingModule }));
  app.use('/api/doctor', createDoctorSignatureRouter({ authModule, doctorSignatureModule }));
  app.use('/api/doctor', createDoctorClinicalRouter({ authModule, clinicalModule, supportingDocumentModule }));
  app.use(
    '/api/patient',
    createPatientRouter({ authModule, patientAppointmentModule, assistantModule, supportingDocumentModule, pwdVerificationModule, rateLimiters }),
  );
  app.use('/api/patient', createPatientClinicalRouter({ authModule, clinicalModule }));
  app.use(
    '/api/staff/appointments',
    createStaffAppointmentRouter({ authModule, patientAppointmentModule }),
  );
  app.use('/api/staff/pwd-verifications', createStaffPwdVerificationRouter({ authModule, pwdVerificationModule }));
  app.use('/api/staff', createStaffOperationsRouter({ authModule, staffOperationsModule, rateLimiters }));
  app.use('/api/staff', createStaffSchedulingRouter({ authModule, schedulingModule: staffSchedulingModule }));
  app.use('/api/staff', createAnalyticsRouter({ authModule, analyticsModule, role: 'staff' }));
  app.use('/api/admin', createAdminAccountRouter({ authModule, adminAccountModule, rateLimiters }));
  app.use('/api/admin', createAdminAuditLogRouter({ authModule, auditLogModule }));
  app.use('/api/admin', createAnalyticsRouter({ authModule, analyticsModule, role: 'admin' }));
  app.use('/api/notifications', createNotificationRouter({ authModule, notificationModule }));
  if (enableAuthorizationProbes) {
    app.use('/api/authz-test', createAuthorizationProbeRouter(authModule));
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
