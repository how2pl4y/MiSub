<script setup>
    import { computed, ref } from 'vue';
    import { useRoute } from 'vue-router';
    import { useI18n } from '../../i18n/index.js';
    import { useThemeStore } from '../../stores/theme.js';
    import logoUrl from '../../assets/logo.png';

    defineProps({ login: Function });
    const { t } = useI18n();
    const route = useRoute();
    const logoFailed = ref(false);
    const themeStore = useThemeStore();
    const returnTo = computed(() => {
        const target = route?.query?.redirect;
        return typeof target === 'string' && /^\/dashboard(?:[/?]|$)/.test(target)
            ? target.split('#')[0] : '/dashboard';
    });
</script>

<template>
    <div class="w-full max-w-[420px] md:max-w-[480px] lg:max-w-[520px] relative z-10 px-6">
        <div
            class="relative bg-white/70 dark:bg-slate-900/70 backdrop-blur-2xl border border-white/50 dark:border-white/10 rounded-[2rem] p-10 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.1)] dark:shadow-none overflow-hidden transition-all duration-500 hover:shadow-[0_20px_60px_-12px_rgba(0,0,0,0.15)]"
        >
            <div class="flex flex-col items-center relative z-10">
                <div class="w-24 h-24 mb-8 relative group cursor-default">
                    <div
                        class="w-full h-full flex items-center justify-center relative z-10 animate-float-slow"
                    >
                        <img
                            v-if="!logoFailed"
                            width="96"
                            height="96"
                            :src="logoUrl"
                            alt="MiSub"
                            class="drop-shadow-2xl"
                            @error="logoFailed = true"
                        />
                        <svg
                            v-else
                            width="96"
                            height="96"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            class="text-primary-500 drop-shadow-2xl"
                            aria-hidden="true"
                        >
                            <circle cx="12" cy="12" r="9" />
                            <path d="M3.6 9h16.8M3.6 15h16.8" />
                            <path d="M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
                        </svg>
                    </div>
                </div>

                <div class="text-center mb-10 animate-fade-in-up">
                    <h1
                        class="text-3xl font-bold text-gray-900 dark:text-white mb-2 tracking-tight"
                    >
                        {{ t('login.welcomeBack') }}
                    </h1>
                    <p class="text-base text-gray-500 dark:text-gray-400 font-medium">
                        {{ t('login.verifyIdentity') }}
                    </p>
                </div>
            </div>

            <div class="flex justify-center">
                <key1017-login-button
                    :key="returnTo + t('login.continueWith1017Key')"
                    :return-to="returnTo"
                    :label="t('login.continueWith1017Key')"
                    :theme="themeStore.theme"
                >
                    <a :href="'/auth/login?returnTo=' + encodeURIComponent(returnTo)">
                        {{ t('login.continueWith1017Key') }}
                    </a>
                </key1017-login-button>
            </div>
        </div>

        <div class="mt-8 text-center animate-fade-in-up animation-delay-300">
            <a
                href="/"
                class="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-sm text-gray-500 dark:text-gray-400 font-medium transition-all hover:-translate-y-0.5 hover:shadow-lg"
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    class="h-4 w-4"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                >
                    <path
                        fill-rule="evenodd"
                        d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z"
                        clip-rule="evenodd"
                    />
                </svg>
                {{ t('login.backHome') }}
            </a>
        </div>
    </div>
</template>

<style scoped>
    @keyframes shake {
        0%,
        100% {
            transform: translateX(0);
        }
        25% {
            transform: translateX(-4px);
        }
        75% {
            transform: translateX(4px);
        }
    }

    .animate-shake {
        animation: shake 0.4s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
    }

    @keyframes blob {
        0%,
        100% {
            transform: translate(0, 0) scale(1);
        }
        33% {
            transform: translate(30px, -50px) scale(1.1);
        }
        66% {
            transform: translate(-20px, 20px) scale(0.9);
        }
    }

    @keyframes float-slow {
        0%,
        100% {
            transform: translateY(0);
        }
        50% {
            transform: translateY(-10px);
        }
    }

    @keyframes pulse-slow {
        0%,
        100% {
            opacity: 0.1;
            transform: scale(1);
        }
        50% {
            opacity: 0.2;
            transform: scale(1.05);
        }
    }

    @keyframes gradient-rotate {
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
    }

    @keyframes fade-in-up {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .animate-blob {
        animation: blob 8s ease-in-out infinite;
    }

    .animate-float-slow {
        animation: float-slow 6s ease-in-out infinite;
    }

    .animate-pulse-slow {
        animation: pulse-slow 4s ease-in-out infinite;
    }

    .animate-gradient-rotate {
        animation: gradient-rotate 20s linear infinite;
    }

    .animate-fade-in-up {
        animation: fade-in-up 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    .animation-delay-2000 {
        animation-delay: 2s;
    }

    .animation-delay-300 {
        animation-delay: 0.3s;
    }

    .fade-enter-active,
    .fade-leave-active {
        transition: opacity 0.2s ease;
    }

    .fade-enter-from,
    .fade-leave-to {
        opacity: 0;
    }

    @media (prefers-reduced-motion: reduce) {
        .animate-blob,
        .animate-float-slow,
        .animate-pulse-slow,
        .animate-gradient-rotate,
        .animate-fade-in-up,
        .animate-shake {
            animation: none !important;
        }
    }
</style>
