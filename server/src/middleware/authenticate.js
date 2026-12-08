import { AUTH_COOKIE_NAME } from '../services/tokenService.js';
import { httpError } from '../utils/httpError.js';

export function createRequireAuth({ tokens, service }) {
  return async function requireAuth(request, _response, next) {
    try {
      const token = request.cookies?.[AUTH_COOKIE_NAME];
      if (!token) throw httpError(401, 'UNAUTHENTICATED', 'Authentication is required.');

      let payload;
      try {
        payload = tokens.verify(token);
      } catch {
        throw httpError(401, 'UNAUTHENTICATED', 'Authentication is required.');
      }
      const profile = await service.getAuthenticatedUser(payload.sub, payload.session_version ?? 0);
      if (profile.role === 'admin' && payload.mfa_verified !== true) {
        throw httpError(401, 'UNAUTHENTICATED', 'Authentication is required.');
      }
      request.authUser = {
        user_profile_id: profile.user_profile_id,
        display_name: profile.display_name,
        role: profile.role,
        status: profile.status,
        approval_status: profile.approval_status,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const createAuthenticate = createRequireAuth;
