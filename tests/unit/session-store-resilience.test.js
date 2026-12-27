import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

const apiMocks = vi.hoisted(() => ({
    fetchInitialData: vi.fn(),
    fetchPublicConfig: vi.fn(),
    login: vi.fn(),
    apiPost: vi.fn(),
    apiGet: vi.fn(),
}));

vi.mock('../../src/lib/api', () => apiMocks);
vi.mock('../../src/lib/http.js', () => ({
    api: { post: apiMocks.apiPost, get: apiMocks.apiGet },
}));
vi.mock('../../src/router', () => ({
    default: { push: vi.fn() },
}));
vi.mock('../../src/utils/errorHandler.js', () => ({
    handleError: vi.fn(),
}));

describe('session store resilience', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
        vi.resetAllMocks();
        apiMocks.apiGet.mockResolvedValue({ ok: true, data: { user: { role: 'admin', permissions: ['admin'] } } });
    });

    it('falls back to the default login entry when public config cannot be fetched', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();

        apiMocks.apiGet.mockRejectedValueOnce({ status: 401 });
        apiMocks.fetchInitialData.mockResolvedValue({
            success: false,
            error: '认证失败,请重新登录',
            errorType: 'auth',
        });
        apiMocks.fetchPublicConfig.mockResolvedValue({
            success: false,
            error: 'HTTP 500',
            errorType: 'server',
        });

        await store.checkSession();

        expect(store.sessionState).toBe('loggedOut');
        expect(store.publicConfig.customLoginPath).toBe('login');
        expect(store.publicConfig.enablePublicPage).toBe(false);
    });

    it('does not let a failed public config request mask a successful authenticated session', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();

        const data = {
            config: { password: 'changed', isDefaultPassword: false },
            misubs: [],
            profiles: [],
        };

        apiMocks.fetchInitialData.mockResolvedValue({ success: true, data });
        apiMocks.fetchPublicConfig.mockResolvedValue({
            success: false,
            error: 'HTTP 500',
            errorType: 'server',
        });

        await store.checkSession();

        expect(store.sessionState).toBe('loggedIn');
        expect(store.initialData).toEqual(data);
        expect(store.publicConfig.customLoginPath).toBe('login');
    });

    it('preserves the last known public config after a later fetch failure', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        const data = { config: {}, misubs: [], profiles: [] };
        apiMocks.fetchInitialData.mockResolvedValue({ success: true, data });
        apiMocks.fetchPublicConfig.mockResolvedValueOnce({
            success: true,
            data: { customLoginPath: 'admin-login', enablePublicPage: true },
        });
        await store.checkSession();

        apiMocks.fetchPublicConfig.mockResolvedValueOnce({ success: false, error: 'network down' });
        await store.checkSession();

        expect(store.publicConfig.customLoginPath).toBe('admin-login');
        expect(store.publicConfig.enablePublicPage).toBe(true);
    });

    it('keeps a failed logout from claiming the session was cleared', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        store.sessionState = 'loggedIn';
        store.role = 'admin';
        apiMocks.apiPost.mockRejectedValue(new Error('network down'));
        apiMocks.fetchInitialData.mockResolvedValue({ success: true, data: {} });

        const errorSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        try {
            await expect(store.logout()).resolves.toBe(false);
            expect(store.sessionState).toBe('loggedIn');
        } finally {
            errorSpy.mockRestore();
        }
    });

    it('does not mark login successful until the server confirms the session', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        apiMocks.fetchInitialData.mockResolvedValue({ success: true, data: {} });
        apiMocks.fetchPublicConfig.mockResolvedValue({ success: true, data: {} });
        await store.checkSession();
        expect(store.sessionState).toBe('loggedIn');
    });
    it('clears cached workspace data when the account menu session is revoked', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        store.sessionState = 'loggedIn';
        store.role = 'admin';
        sessionStorage.setItem('misub_data_cache', 'private-data');
        apiMocks.apiGet.mockRejectedValue({ status: 401 });
        await store.verifyCurrentSession();
        expect(store.sessionState).toBe('loggedOut');
        expect(sessionStorage.getItem('misub_data_cache')).toBeNull();
    });

    it('keeps current workspace state during an account service outage and rejects a non-admin role', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        store.sessionState = 'loggedIn';
        store.role = 'admin';
        apiMocks.apiGet.mockRejectedValueOnce({ status: 503 });
        await store.verifyCurrentSession();
        expect(store.sessionState).toBe('loggedIn');
        apiMocks.apiGet.mockResolvedValueOnce({ ok: true, data: { user: { role: 'member' } } });
        await store.verifyCurrentSession();
        expect(store.sessionState).toBe('loggedOut');
    });
    it('allows ordinary users to log in without requesting administrator data', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        apiMocks.apiGet.mockResolvedValue({ ok: true, data: { user: { role: 'user', permissions: ['user'] } } });
        apiMocks.fetchPublicConfig.mockResolvedValue({ success: true, data: { enablePublicPage: false } });
        await store.checkSession();
        expect(store.sessionState).toBe('loggedIn');
        expect(store.role).toBe('user');
        expect(store.homePath).toBe('/dashboard/subscriptions');
        expect(store.isAdmin).toBe(false);
        expect(apiMocks.fetchInitialData).not.toHaveBeenCalled();
        expect(store.initialData).toBeNull();
        await store.verifyCurrentSession();
        expect(store.sessionState).toBe('loggedIn');
    });

    it('denies a user grant without the profile viewing permission', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        apiMocks.apiGet.mockResolvedValue({ ok: true, data: { user: { role: 'user', permissions: [] } } });
        apiMocks.fetchPublicConfig.mockResolvedValue({ success: true, data: {} });
        await store.checkSession();
        expect(store.sessionState).toBe('loggedOut');
        expect(apiMocks.fetchInitialData).not.toHaveBeenCalled();
    });
    it('signs in a guest without accessing administrator data', async () => {
        const { useSessionStore } = await import('../../src/stores/session.js');
        const store = useSessionStore();
        apiMocks.apiGet.mockResolvedValue({ ok: true, data: { user: { role: 'guest', permissions: ['guest'] } } });
        apiMocks.fetchPublicConfig.mockResolvedValue({ success: true, data: { enablePublicPage: false } });
        await store.checkSession();
        expect(store.sessionState).toBe('loggedIn');
        expect(store.role).toBe('guest');
        expect(store.homePath).toBe('/');
        expect(store.publicConfig.enablePublicPage).toBe(false);
        expect(apiMocks.fetchInitialData).not.toHaveBeenCalled();
        await store.verifyCurrentSession();
        expect(store.sessionState).toBe('loggedIn');
    });
});
