/**
 * Shared HTTP helpers for API requests.
 * Centralizes JSON handling, credentials, and error normalization.
 */

export class APIError extends Error {
    constructor(message, status = 500, data = null) {
        super(message);
        this.name = 'APIError';
        this.status = status;
        this.data = data;
    }
}

let unauthorizedHandler = null;

export function configureUnauthorizedHandler(handler) {
    unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

const buildHeaders = (headers, body) => {
    if (headers instanceof Headers) {
        return headers;
    }
    const resolved = new Headers(headers || {});
    if (!resolved.has('Content-Type') && body !== undefined) {
        resolved.set('Content-Type', 'application/json');
    }
    return resolved;
};

const parseJson = async (response) => {
    const text = await response.text();
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch (e) {
        return text;
    }
};

export async function request(url, options = {}) {
    const { headers, body, ...rest } = options;
    const resolvedHeaders = new Headers(buildHeaders(headers, body));
    const method = (rest.method || 'GET').toUpperCase();
    const pathname = url.split('?')[0];
    const publicWrites = ['/api/public/guestbook', '/api/system/error_report'];
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) &&
        (pathname.startsWith('/api/') || pathname.startsWith('/auth/logout')) &&
        !publicWrites.includes(pathname)) {
        const tokenResponse = await request('/auth/csrf', { signal: rest.signal, cache: 'no-store' });
        const token = tokenResponse?.data?.csrfToken;
        if (!token) throw new APIError('Authentication unavailable', 503);
        resolvedHeaders.set('X-CSRF-Token', token);
    }
    const response = await fetch(url, {
        credentials: 'include',
        ...rest,
        body,
        headers: resolvedHeaders,
    });

    const data = await parseJson(response);
    if (!response.ok) {
        if (response.status === 401) {
            try {
                unauthorizedHandler?.({ url, data });
            } catch (error) {
                console.warn('[HTTP] Unauthorized handler failed:', error);
            }
        }
        const message = data?.message || data?.error?.message || data?.error || `HTTP ${response.status}`;
        throw new APIError(message, response.status, data);
    }

    return data;
}

const stringifyBody = (data) => (data === undefined ? undefined : JSON.stringify(data));

export const api = {
    get: (url, options = {}) => request(url, { ...options, method: 'GET' }),
    post: (url, data, options = {}) =>
        request(url, { ...options, method: 'POST', body: stringifyBody(data) }),
    put: (url, data, options = {}) =>
        request(url, { ...options, method: 'PUT', body: stringifyBody(data) }),
    patch: (url, data, options = {}) =>
        request(url, { ...options, method: 'PATCH', body: stringifyBody(data) }),
    del: (url, options = {}) => request(url, { ...options, method: 'DELETE' }),
};
