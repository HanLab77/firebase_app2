import { defineConfig } from 'vite'
import { resolve } from 'node:path'

// 여러 HTML 페이지를 함께 빌드하기 위한 멀티 페이지 설정
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        student: resolve(import.meta.dirname, 'student.html'),
        teacher: resolve(import.meta.dirname, 'teacherMonitor.html'),
      },
    },
  },
})
