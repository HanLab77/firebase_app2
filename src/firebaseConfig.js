// =========================================================
// Firebase 설정 — 값은 .env 파일의 환경 변수에서 불러옵니다.
// 다른 JS 파일에서는 필요한 것만 import 해서 사용하세요.
//   예) import { auth, db } from './firebaseConfig.js'
// =========================================================
import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
}

// 필수 값이 비어 있으면 콘솔에 알려 주기
const required = ['apiKey', 'authDomain', 'projectId', 'appId']
const missing = required.filter((k) => !firebaseConfig[k])
if (missing.length) {
  console.error(
    `[Firebase] .env 설정이 비어 있어요: ${missing.join(', ')}\n` +
      '.env 파일에 값을 넣은 뒤 개발 서버(npm run dev)를 다시 시작해 주세요.',
  )
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)

// ---------------------------------------------------------
// 관리자(교사) — .env의 VITE_ADMIN_UIDS (쉼표로 여러 명)
// ---------------------------------------------------------
export const ADMIN_UIDS = (env.VITE_ADMIN_UIDS ?? '')
  .split(',')
  .map((uid) => uid.trim())
  .filter(Boolean)

/** 로그인한 사용자가 관리자 UID 목록에 있는지 */
export function isAdmin(user) {
  return Boolean(user) && ADMIN_UIDS.includes(user.uid)
}

export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' }) // 매번 계정 선택 창 표시
