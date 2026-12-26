export const VIEWER_HOME = '/dashboard/subscriptions';
export const VIEWER_PERMISSION = 'profiles.read';

// The admin role grants the entire shared MiSub management workspace. The
// explicit list mirrors those capabilities in the 1017K authorization center.
export const ADMIN_PERMISSIONS = Object.freeze([
    'dashboard.read',
    'subscriptions.read', 'subscriptions.write',
    'nodes.read', 'nodes.write',
    'profiles.read', 'profiles.write',
    'settings.read', 'settings.write',
    'templates.manage', 'backup.manage', 'logs.manage',
    'clients.manage', 'guestbook.manage', 'cron.manage', 'system.manage',
]);

export function getAppRole(user) {
    if (user?.role === 'admin') return 'admin';
    if (user?.role === 'user' && Array.isArray(user.permissions) && user.permissions.includes(VIEWER_PERMISSION)) return 'user';
    return null;
}

export function getRoleHome(role) {
    return role === 'user' ? VIEWER_HOME : '/dashboard';
}
