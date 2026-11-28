import { defineConfig } from 'vite'
import { resolve } from 'node:path'

const root = import.meta.dirname

// Firebase 모듈을 기능별 청크로 나눕니다.
// (메인 페이지는 auth만, 학생·교사 페이지는 firestore까지 받도록 → 첫 화면이 가벼워지고 브라우저 캐시도 잘 됨)
function firebaseChunkName(id) {
  const m = id.match(/node_modules[\\/]@firebase[\\/]([^\\/]+)/)
  if (!m) return null
  const pkg = m[1]
  if (pkg.startsWith('auth')) return 'firebase-auth'
  if (pkg.startsWith('firestore')) return 'firebase-firestore'
  if (pkg.startsWith('storage')) return 'firebase-storage'
  return 'firebase-core' // app, util, component, logger 등 공통 모듈
}

export default defineConfig({
  // Netlify는 도메인 루트(/)에서 서비스하므로 base는 기본값 '/'
  base: '/',

  build: {
    outDir: 'dist', // Netlify 'Publish directory'와 같아야 함
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false, // 배포본에 원본 소스 노출하지 않음
    // Firestore 청크가 커서 기본 경고(500kB) 기준을 조금 올림
    chunkSizeWarningLimit: 800,

    rolldownOptions: {
      // 여러 HTML 페이지를 함께 빌드하기 위한 멀티 페이지 설정
      input: {
        main: resolve(root, 'index.html'),
        student: resolve(root, 'student.html'),
        teacher: resolve(root, 'teacherMonitor.html'),
      },
      output: {
        codeSplitting: {
          groups: [
            { name: firebaseChunkName, debugName: 'firebase', test: /node_modules[\\/]@firebase[\\/]/ },
          ],
        },
      },
    },
  },

  // 로컬 개발 서버
  server: {
    port: 5173,
    open: false,
  },
  // 빌드 결과 미리보기 (npm run preview)
  preview: {
    port: 4173,
  },
})
