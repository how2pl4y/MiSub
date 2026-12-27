// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { handleApiRequest } from '../../functions/modules/api-router.js';
import { handleAuthRoute, requireAdmin, requireAppUser } from '../../functions/modules/auth-middleware.js';
import { onRequest } from '../../functions/[[path]].js';
import { authEnv, origin, sessionCookie } from './auth-1017-fixture.js';

describe('1017K administrator access', () => {
    it('rejects a legacy cookie and retires all password login, logout and diagnostics routes', async () => {
        const env = { ...authEnv(), ADMIN_PASSWORD: 'admin' };
        const denied = await handleApiRequest(new Request(origin + '/api/settings', {
            headers: { Cookie: 'auth_session=old-value' },
        }), env);
        expect(denied.status).toBe(401);
        for (const path of ['/login', '/logout', '/settings/password', '/auth_check', '/auth_debug']) {
            expect((await handleApiRequest(new Request(origin + '/api' + path), env)).status).toBe(410);
        }
    });

    it('requires the exact admin role and accepts authorized users', async () => {
        const request = () => new Request(origin + '/api/settings', { headers: { Cookie: sessionCookie } });
        expect((await requireAdmin(request(), authEnv('member'))).response.status).toBe(403);
        expect((await requireAdmin(request(), authEnv())).ok).toBe(true);
        expect((await requireAdmin(request(), authEnv('admin', ['user']))).response.status).toBe(403);
        expect((await requireAdmin(request(), authEnv('admin', []))).response.status).toBe(403);
    });

    it('requires SDK CSRF on admin write APIs and accepts same-origin valid tokens', async () => {
        const env = authEnv();
        const request = (token) => new Request(origin + '/api/settings', {
            method: 'POST', headers: { Cookie: sessionCookie, Origin: origin, 'X-CSRF-Token': token || '' },
        });
        expect((await requireAdmin(request(), env, { csrf: true })).response.status).toBe(403);
        const response = await handleAuthRoute(new Request(origin + '/auth/csrf', {
            headers: { Cookie: sessionCookie },
        }), env);
        const { data } = await response.json();
        expect((await requireAdmin(request(data.csrfToken), env, { csrf: true })).ok).toBe(true);
    });

    it('fails closed when authentication configuration or the center is unavailable', async () => {
        const request = () => new Request(origin + '/api/settings', { headers: { Cookie: sessionCookie } });
        expect((await requireAdmin(request(), {})).response.status).toBe(503);
        const env = authEnv();
        env.AUTH.verifySession = vi.fn().mockRejectedValue(new Error('offline'));
        expect((await requireAdmin(request(), env)).response.status).toBe(503);
    });
    it('only grants ordinary users the enabled public profile catalog', async () => {
        const records = {
            worker_settings_v1: JSON.stringify({ profileToken: 'profiles', enablePublicPage: false, externalApi: { tokens: [{ token: 'secret-api' }] } }),
            misub_profiles_v1: JSON.stringify([
                { id: 'public-id', linkId: 'rotated-link', name: 'Public', isPublic: true, enabled: true, subscriptions: ['source-id'] },
                { id: 'private-id', name: 'Private', isPublic: false, enabled: true },
                { id: 'disabled-id', name: 'Disabled', isPublic: true, enabled: false },
            ]),
        };
        const env = { ...authEnv('user'), MISUB_KV: { get: async (key) => records[key] ?? null, put: async () => {}, delete: async () => {} } };
        const request = (path, method = 'GET') => new Request(origin + path, { method, headers: { Cookie: sessionCookie } });
        const response = await handleApiRequest(request('/api/viewer/profiles'), env);
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body.data).toHaveLength(1);
        expect(body.data[0]).toMatchObject({ id: 'public-id', linkId: 'rotated-link', name: 'Public', subscriptionCount: 1 });
        expect(JSON.stringify(body)).not.toMatch(/private-id|disabled-id|source-id|secret-api/);
        for (const path of ['/api/data', '/api/settings', '/api/system/export', '/api/misubs', '/api/guestbook/manage']) {
            expect((await handleApiRequest(request(path), env)).status).toBe(403);
        }
        expect((await handleApiRequest(request('/api/viewer/profiles', 'POST'), env)).status).toBe(405);
        expect((await requireAppUser(request('/api/viewer/profiles'), authEnv('user', []))).response.status).toBe(403);
        expect((await requireAppUser(request('/api/viewer/profiles'), authEnv('user', ['admin']))).response.status).toBe(403);
        const dashboard = await onRequest({ request: request('/dashboard/settings'), env });
        expect(dashboard.status).toBe(303);
        expect(dashboard.headers.get('Location')).toBe('/dashboard/subscriptions');
        const viewer = await onRequest({ request: request('/dashboard/subscriptions'), env,
            next: () => new Response('<html>MiSub</html>', { headers: { 'Content-Type': 'text/html' } }) });
        expect(viewer.status).toBe(200);
    });
    it('lets guests use public routes while denying private workspace and profile catalog access', async () => {
        const env = { ...authEnv('guest'), MISUB_KV: {
            get: async () => null, put: async () => {}, delete: async () => {},
        } };
        const request = (path) => new Request(origin + path, { headers: { Cookie: sessionCookie } });
        expect((await requireAppUser(request('/api/viewer/profiles'), env)).response.status).toBe(403);
        expect((await handleApiRequest(request('/api/viewer/profiles'), env)).status).toBe(403);
        expect((await handleApiRequest(request('/api/data'), env)).status).toBe(403);
        expect((await handleApiRequest(request('/api/public/profiles'), env)).status).toBe(200);
        const dashboard = await onRequest({ request: request('/dashboard/subscriptions'), env });
        expect(dashboard.status).toBe(303);
        expect(dashboard.headers.get('Location')).toBe('/');
    });
});
