import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localRenderPlugin } from './scripts/render-plugin.mjs';

export default defineConfig({ plugins: [react(), localRenderPlugin()], server: { host: '127.0.0.1', watch: { ignored: ['**/.render-jobs/**', '**/exports/**'] } } });
