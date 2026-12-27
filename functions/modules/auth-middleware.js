import { AuthError, create1017Key } from './1017k.js';
import { getAppRole } from '../../src/shared/access-policy.js';

const clients = new WeakMap();

function getKey(request, env) {
    if (!clients.has(request)) clients.set(request, create1017Key(env));
    return clients.get(request);
}

function unavailable() {
    return Response.json({ error: 'Authentication unavailable' }, {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
    });
}

export async function handleAuthRoute(request, env) {
    try {
        const key = getKey(request, env);
        const response = (await key.handle(request)) || new Response('Not Found', { status: 404 });
        if (/(?:^|;\s*)auth_session=/.test(request.headers.get('Cookie') || '')) {
            response.headers.append('Set-Cookie', 'auth_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
        }
        return response;
    } catch {
        return unavailable();
    }
}

export async function requireAppUser(request, env, { page = false, csrf = false, adminOnly = false, allowGuest = false } = {}) {
    try {
        const key = getKey(request, env);
        const result = await key.requireUser(request, { mode: page ? 'page' : 'api' });
        if (!result.ok) return result;
        const role = getAppRole(result.user);
        if (!role || (adminOnly && role !== 'admin') || (role === 'guest' && !allowGuest)) {
            return { ok: false, response: key.errorResponse(new AuthError('forbidden')) };
        }
        if (csrf && !(await key.verifyCsrf(request))) {
            return { ok: false, response: key.errorResponse(new AuthError('forbidden')) };
        }
        return result;
    } catch {
        return { ok: false, response: unavailable() };
    }
}

export async function requireAdmin(request, env, options = {}) {
    return requireAppUser(request, env, { ...options, adminOnly: true });
}

export async function isAppAuthenticated(request, env) {
    return (await requireAppUser(request, env)).ok;
}

// Public and subscription routes use this check to decide whether to expose admin-only data.
export async function authMiddleware(request, env) {
    return (await requireAdmin(request, env)).ok;
}
