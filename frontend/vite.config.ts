import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'preserve-render-blocking-entry',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler: html => html.replace('<script type="module" ', '<script type="module" blocking="render" '),
      },
    },
  ],
  test: {
    environment: 'node'
  }
});
