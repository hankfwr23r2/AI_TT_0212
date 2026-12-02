/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
    // Chạy test ở múi giờ khác Asia/Ho_Chi_Minh để bắt lỗi phụ thuộc giờ máy.
    env: { TZ: 'America/Los_Angeles' },
  },
})
