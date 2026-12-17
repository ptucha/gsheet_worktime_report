import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [vue()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000', // перенаправляем все /api/* на сервер
    }
  },
})
