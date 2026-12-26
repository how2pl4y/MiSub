import { AuthError, create1017Key } from './1017k.js';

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
        return (await key.handle(request)) || new Response('Not Found', { status: 404 });
    } catch {
        return unavailable();
    }
}

export async function requireAdmin(request, env, { page = false, csrf = false } = {}) {
    try {
        const key = getKey(request, env);
        const result = await key.requireUser(request, { role: 'admin', mode: page ? 'page' : 'api' });
        if (!result.ok) return result;
        if (csrf && !(await key.verifyCsrf(request))) {
            return { ok: false, response: key.errorResponse(new AuthError('forbidden')) };
        }
        return result;
    } catch {
        return { ok: false, response: unavailable() };
    }
}

// Public and subscription routes use this check to decide whether to expose admin-only data.
export async function authMiddleware(request, env) {
    return (await requireAdmin(request, env)).ok;
}
