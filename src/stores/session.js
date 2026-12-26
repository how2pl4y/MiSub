import { ref } from 'vue';
import { defineStore } from 'pinia';
import { fetchInitialData, fetchPublicConfig } from '../lib/api';
import { api } from '../lib/http.js';
import { handleError } from '../utils/errorHandler.js';
import { useDataStore } from './useDataStore';
import { t } from '../i18n/index.js';

export const useSessionStore = defineStore('session', () => {
    const sessionState = ref('loading'); // loading, loggedIn, loggedOut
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

    async function checkSession() {
        // Parallel fetch of initial data (auth check) and public config
        const [dataResult, pConfigResult] = await Promise.all([
            fetchInitialData(),
            fetchPublicConfig(),
        ]);

        // Update public config
        if (pConfigResult.success) {
            publicConfig.value = pConfigResult.data;
            hasLoadedPublicConfig.value = true;
        } else if (!hasLoadedPublicConfig.value) {
            // Fail closed on the first load; preserve a known-good config on later retries.
            publicConfig.value = {
                ...disabledPublicConfig,
                customPage: { ...disabledPublicConfig.customPage },
            };
        }

        if (dataResult.success) {
            initialData.value = dataResult.data;
            if (dataResult.data.config) {
                subscriptionConfig.value = dataResult.data.config;
            }

            // 直接注入数据到 dataStore，避免 Dashboard 重复请求
            const dataStore = useDataStore();
            dataStore.hydrateFromData(dataResult.data);

            sessionState.value = 'loggedIn';
        } else {
            // Auth failed or other error
            initialData.value = null;
            subscriptionConfig.value = {};
            useDataStore().clearCachedData();
            if (dataResult.errorType === 'auth') {
                sessionState.value = 'loggedOut';
            } else {
                // Network or other error, still show logged out
                console.error('Session check failed:', dataResult.error);
                handleError(
                    new Error(dataResult.error || t('settings.sessionCheckFailed')),
                    t('settings.sessionCheckContext'),
                    {
                        errorType: dataResult.errorType,
                    }
                );
                sessionState.value = 'loggedOut';
            }
        }
    }

    function login() {
        window.location.assign('/auth/login?returnTo=%2Fdashboard');
    }

    async function handleUnauthorized() {
        if (sessionState.value !== 'loggedIn') return false;
        sessionState.value = 'loggedOut';
        initialData.value = null;
        subscriptionConfig.value = {};
        securityWarning.value = null;
        useDataStore().clearCachedData();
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
                if (result?.data?.user?.role !== 'admin') await handleUnauthorized();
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
            const sessionCheck = await fetchInitialData();
            if (sessionCheck.success || sessionCheck.errorType !== 'auth') {
                sessionState.value = 'loggedIn';
                handleError(new Error(t('settings.logoutFailed')), t('settings.logoutContext'), {
                    errorType: 'logout_failed',
                });
                return false;
            }
        }

        sessionState.value = 'loggedOut';
        initialData.value = null;
        subscriptionConfig.value = {};
        securityWarning.value = null;

        // 清除缓存数据
        const dataStore = useDataStore();
        dataStore.clearCachedData();

        // 跳转到首页（公开页）
        window.location.assign('/signed-out');
    }

    return {
        sessionState,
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
