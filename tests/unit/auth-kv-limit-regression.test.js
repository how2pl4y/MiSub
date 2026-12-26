// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { handleAuthRoute, requireAdmin } from '../../functions/modules/auth-middleware.js';
import { authEnv, origin, sessionCookie } from './auth-1017-fixture.js';

describe('1017K sessions are independent of MiSub KV credentials', () => {
    it('starts a PKCE transaction without accessing KV', async () => {
        const get = vi.fn().mockRejectedValue(new Error('KV paused'));
        const env = { ...authEnv(), MISUB_KV: { get, put: get } };
        const response = await handleAuthRoute(new Request(origin + '/auth/login?returnTo=%2Fdashboard', { headers: { Cookie: 'auth_session=old' } }), env);
        expect(response.status).toBe(303);
        const target = new URL(response.headers.get('Location'));
        expect(target.origin).toBe(env.AUTH_ORIGIN);
        expect(target.searchParams.get('client_id')).toBe('misub');
        expect(target.searchParams.get('code_challenge_method')).toBe('S256');
        expect(response.headers.get('Set-Cookie')).toContain('HttpOnly; Secure');
        expect(response.headers.getSetCookie()).toContain('auth_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
        expect(get).not.toHaveBeenCalled();
    });

    it('rechecks each request against the center and rejects a revoked session', async () => {
        const env = authEnv();
        const request = () => new Request(origin + '/api/settings', { headers: { Cookie: sessionCookie } });
        expect((await requireAdmin(request(), env)).ok).toBe(true);
        env.AUTH.verifySession = async () => ({ ok: false, error: { code: 'unauthenticated', message: 'revoked' } });
        expect((await requireAdmin(request(), env)).response.status).toBe(401);
    });
});
