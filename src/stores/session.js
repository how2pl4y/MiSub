import { computed, ref } from 'vue';
import { getAppRole, getRoleHome } from '../shared/access-policy.js';
import { defineStore } from 'pinia';
import { fetchInitialData, fetchPublicConfig } from '../lib/api';
import { api } from '../lib/http.js';
import { handleError } from '../utils/errorHandler.js';
import { useDataStore } from './useDataStore';
import { t } from '../i18n/index.js';

export const useSessionStore = defineStore('session', () => {
    const sessionState = ref('loading'); // loading, loggedIn, loggedOut
    const role = ref(null);
    const isAdmin = computed(() => role.value === 'admin');
    const homePath = computed(() => getRoleHome(role.value));
    const initialData = ref(null);
    const subscriptionConfig = ref({}); // [NEW] Added subscriptionConfig
    const securityWarning = ref(null);
    const defaultPublicConfig = Object.freeze({
        enablePublicPage: true,
        isLoginPath: false,
        customLoginPath: 'login',
        customPage: {
            enabled: false,
            useDefaultLayout: true,
            allowExternalStylesheets: false,
            allowScripts: false,
            hideBranding: false,
            hideHeader: false,
            hideFooter: false,
        },
    });

    const disabledPublicConfig = Object.freeze({
        ...defaultPublicConfig,
        enablePublicPage: false,
    });

    const publicConfig = ref({
        ...defaultPublicConfig,
        customPage: { ...defaultPublicConfig.customPage },
    }); // Default true until fetched
    const hasLoadedPublicConfig = ref(false);

    function clearAdminData() {
        initialData.value = null;
        subscriptionConfig.value = {};
        securityWarning.value = null;
        useDataStore().clearCachedData();
    }

    async function checkSession() {
        // Check the 1017K role before fetching any privileged MiSub data.
        const [identity, pConfigResult] = await Promise.all([
            api.get('/auth/me', { cache: 'no-store' })
                .then((result) => ({ user: result?.data?.user }))
                .catch((error) => ({ error })),
            fetchPublicConfig(),
        ]);

        if (pConfigResult.success) {
            publicConfig.value = pConfigResult.data;
            hasLoadedPublicConfig.value = true;
        } else if (!hasLoadedPublicConfig.value) {
            publicConfig.value = {
                ...disabledPublicConfig,
                customPage: { ...disabledPublicConfig.customPage },
            };
        }

        const nextRole = getAppRole(identity.user);
        if (!nextRole) {
            clearAdminData();
            role.value = null;
            sessionState.value = 'loggedOut';
            if (identity.error && ![401, 403].includes(identity.error.status)) {
                handleError(identity.error, t('settings.sessionCheckContext'));
            }
            return;
        }

        if (nextRole !== 'admin') {
            clearAdminData();
            role.value = nextRole;
            sessionState.value = 'loggedIn';
            return;
        }

        const dataResult = await fetchInitialData();
        if (dataResult.success) {
            initialData.value = dataResult.data;
            subscriptionConfig.value = dataResult.data.config || {};
            useDataStore().hydrateFromData(dataResult.data);
            role.value = 'admin';
            sessionState.value = 'loggedIn';
        } else {
            clearAdminData();
            role.value = null;
            sessionState.value = 'loggedOut';
            if (dataResult.errorType !== 'auth') {
                handleError(new Error(dataResult.error || t('settings.sessionCheckFailed')),
                    t('settings.sessionCheckContext'), { errorType: dataResult.errorType });
            }
        }
    }

    function login() {
        window.location.assign('/auth/login?returnTo=%2Fdashboard');
    }

    async function handleUnauthorized() {
        if (sessionState.value !== 'loggedIn') return false;
        sessionState.value = 'loggedOut';
        role.value = null;
        clearAdminData();
        return true;
    }

    let sessionVerification = null;

    // The SDK handles its own account menu refresh. Recheck the app role as well
    // without replacing unsaved workspace data when returning to an open tab.
    function verifyCurrentSession() {
        if (sessionState.value !== 'loggedIn') return;
        if (sessionVerification) return sessionVerification;
        sessionVerification = api.get('/auth/me', { cache: 'no-store' })
            .then(async (result) => {
                const nextRole = getAppRole(result?.data?.user);
                if (!nextRole) {
                    await handleUnauthorized();
                } else if (nextRole !== role.value) {
                    // Full navigation discards admin-only data already held in memory.
                    clearAdminData();
                    window.location.replace(getRoleHome(nextRole));
                }
            })
            .catch(async (error) => {
                if (error.status === 401 || error.status === 403) await handleUnauthorized();
            })
            .finally(() => {
                sessionVerification = null;
            });
        return sessionVerification;
    }

    async function logout() {
        let logoutConfirmed = false;
        try {
            await api.post('/auth/logout');
            logoutConfirmed = true;
        } catch (error) {
            console.warn('Logout request failed:', error);
        }

        if (!logoutConfirmed) {
            try {
                const current = await api.get('/auth/me', { cache: 'no-store' });
                logoutConfirmed = !getAppRole(current?.data?.user);
            } catch (error) {
                logoutConfirmed = error.status === 401 || error.status === 403;
            }
            if (!logoutConfirmed) {
                handleError(new Error(t('settings.logoutFailed')), t('settings.logoutContext'), {
                    errorType: 'logout_failed',
                });
                return false;
            }
        }

        sessionState.value = 'loggedOut';
        role.value = null;
        clearAdminData();
        window.location.assign('/signed-out');
    }

    return {
        sessionState,
        role,
        isAdmin,
        homePath,
        initialData,
        publicConfig,
        subscriptionConfig,
        securityWarning,
        checkSession,
        handleUnauthorized,
        verifyCurrentSession,
        login,
        logout,
    };
});
