// =========================================================
// 메인 페이지 (index.html) — Google 로그인 관리
// 로그인한 사용자에게만 학생 활동 / 교사 모니터링 버튼을 보여줍니다.
// =========================================================
import './styles.css'
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth'
import { auth, googleProvider, isAdmin } from './firebaseConfig.js'

const $ = (sel) => document.querySelector(sel)

const loginSection = $('#loginSection')
const roleSection = $('#roleSection')
const loginBtn = $('#loginBtn')
const loginStatus = $('#loginStatus')
const userBox = $('#userBox')
const userName = $('#userName')
const userPhoto = $('#userPhoto')
const logoutBtn = $('#logoutBtn')
const welcomeName = $('#welcomeName')

const ERROR_MESSAGES = {
  'auth/popup-closed-by-user': '로그인 창이 닫혔어요. 다시 시도해 주세요.',
  'auth/cancelled-popup-request': '',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/unauthorized-domain':
    '이 주소는 로그인이 허용되지 않았어요. Firebase 콘솔 > Authentication > 설정 > 승인된 도메인에 추가해 주세요.',
  'auth/operation-not-allowed':
    'Google 로그인이 꺼져 있어요. Firebase 콘솔 > Authentication > 로그인 방법에서 Google을 사용 설정해 주세요.',
  'auth/invalid-api-key': 'Firebase 설정값(.env)을 확인해 주세요.',
}

function setStatus(text, isError = false) {
  loginStatus.textContent = text
  loginStatus.classList.toggle('error', isError)
}

// ----- 로그인 / 로그아웃 -----
loginBtn.addEventListener('click', async () => {
  loginBtn.disabled = true
  setStatus('로그인 창을 여는 중이에요…')
  try {
    await signInWithPopup(auth, googleProvider)
    setStatus('')
  } catch (err) {
    // 팝업이 차단된 환경(일부 모바일·학교 PC)에서는 페이지 이동 방식으로 재시도
    if (err.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider)
      return
    }
    console.error(err)
    const msg = ERROR_MESSAGES[err.code] ?? `로그인하지 못했어요. (${err.code ?? err.message})`
    setStatus(msg, Boolean(msg))
  } finally {
    loginBtn.disabled = false
  }
})

logoutBtn.addEventListener('click', async () => {
  await signOut(auth)
})

// ----- 로그인 상태에 따라 화면 전환 -----
onAuthStateChanged(auth, (user) => {
  document.body.classList.remove('auth-loading')
  const loggedIn = Boolean(user)

  loginSection.hidden = loggedIn
  roleSection.hidden = !loggedIn
  userBox.hidden = !loggedIn

  // 교사 모니터링 버튼은 관리자 UID로 로그인한 경우에만 표시
  const admin = isAdmin(user)
  $('#teacherBtn').hidden = !admin
  $('.role-cards').classList.toggle('single', !admin)

  if (user) {
    const name = user.displayName || user.email
    userName.textContent = name
    welcomeName.textContent = name
    if (user.photoURL) {
      userPhoto.src = user.photoURL
      userPhoto.hidden = false
    } else {
      userPhoto.hidden = true
    }
  }
})
