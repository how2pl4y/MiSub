export const origin = 'https://example.com';
export const sessionCookie = '__Host-1017s=' + 's'.repeat(43);

export function authEnv(role = 'admin', permissions = role === 'user' ? ['profiles.read'] : []) {
    return {
        APP_ID: 'misub',
        APP_ORIGIN: origin,
        AUTH_ORIGIN: 'https://key.example.com',
        APP_SECRET: 'a'.repeat(43),
        TX_SECRET: 'b'.repeat(43),
        AUTH: {
            async verifySession() {
                return { ok: true, data: { user: {
                    appId: 'misub', id: 'stable-id', username: 'fixture', displayName: 'fixture',
                    avatar: null, role, permissions, sessionExpiresAt: Math.floor(Date.now() / 1000) + 300,
                } } };
            },
            async revokeAppSession() { return { ok: true, data: { signedOut: true } }; },
        },
    };
}
