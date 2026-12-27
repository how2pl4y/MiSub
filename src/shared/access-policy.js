export const VIEWER_HOME = '/dashboard/subscriptions';
const ROLES = ['admin', 'user', 'guest'];

// Each application role has exactly one matching permission in 1017K.
export function getAppRole(user) {
    if (ROLES.includes(user?.role) && Array.isArray(user.permissions) && user.permissions.includes(user.role)) {
        return user.role;
    }
    return null;
}

export function getRoleHome(role) {
    if (role === 'user') return VIEWER_HOME;
    if (role === 'guest') return '/';
    return '/dashboard';
}
