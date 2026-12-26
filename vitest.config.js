import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
    plugins: [
        vue({
            template: {
                compilerOptions: {
                    isCustomElement: (tag) => ['key1017-login-button', 'key1017-account'].includes(tag),
                },
            },
        }),
    ],
    test: {
        globals: true,
        environment: 'happy-dom',
        setupFiles: ['./tests/setup.js'],
        passWithNoTests: true,
        include: ['tests/**/*.{test,spec}.{js,ts}'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'json', 'html'],
            include: ['src/**/*.{js,vue}', 'functions/**/*.js'],
            exclude: ['node_modules', 'dist', 'dev-dist'],
        },
    },
    resolve: {
        alias: {
            '@': '/src',
        },
    },
});
