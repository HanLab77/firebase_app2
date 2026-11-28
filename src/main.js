// =========================================================
// 학생 활동 페이지 (student.html)
// API Key 확인 → 챗봇 대화(3~7회) → 대화 끝내기와 함께 제출
// =========================================================
import './styles.css'
import './student.css'
import {
  GREETING,
  MAX_TURNS,
  MIN_TURNS,
  getChatReply,
  verifyApiKey,
} from './chatbot.js'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from './firebaseConfig.js'
import { submitActivity } from './submission.js'

const $ = (sel) => document.querySelector(sel)
const KEY_STORAGE = 'openai_api_key' // 탭을 닫으면 사라지는 sessionStorage에만 저장

// ---------------------------------------------------------
// 상태
// ---------------------------------------------------------
const state = {
  user: null, // 로그인한 Firebase 사용자
  apiKey: '',
  chatStartedAt: null, // 첫 메시지를 보낸 시각
  chatEndedAt: null, // '대화 끝내기'를 누른 시각
  history: [], // {role, content}[] — 첫인사 포함
  userTurns: 0,
  waiting: false,
  submitting: false,
  chatEnded: false,
}

// ---------------------------------------------------------
// 진행 단계 표시
// ---------------------------------------------------------
function setStep(step) {
  const sections = { key: '#keySection', chat: '#chatSection', done: '#doneSection' }
  for (const [name, sel] of Object.entries(sections)) {
    $(sel).hidden = name !== step
  }
  const order = ['key', 'chat', 'done']
  const current = order.indexOf(step)
  document.querySelectorAll('.progress li').forEach((li, i) => {
    li.classList.toggle('active', i === current)
    li.classList.toggle('complete', i < current)
  })
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// ---------------------------------------------------------
// 1. API Key 확인
// ---------------------------------------------------------
const keyForm = $('#keyForm')
const keyInput = $('#apiKey')
const keyStatus = $('#keyStatus')
const keyBtn = $('#keyBtn')

function setKeyStatus(text, type = '') {
  keyStatus.textContent = text
  keyStatus.className = `status ${type}`
}

async function checkKey(key) {
  keyBtn.disabled = true
  setKeyStatus('API Key를 확인하고 있어요…', 'loading')
  try {
    await verifyApiKey(key)
    state.apiKey = key
    sessionStorage.setItem(KEY_STORAGE, key)
    setKeyStatus('')
    startChat()
  } catch (err) {
    sessionStorage.removeItem(KEY_STORAGE)
    setKeyStatus(err.message || 'API Key를 확인하지 못했어요.', 'error')
  } finally {
    keyBtn.disabled = false
  }
}

keyForm.addEventListener('submit', (e) => {
  e.preventDefault()
  const key = keyInput.value.trim()
  if (!key) {
    setKeyStatus('API Key를 입력해 주세요.', 'error')
    return
  }
  checkKey(key)
})

$('#toggleKey').addEventListener('click', (e) => {
  const show = keyInput.type === 'password'
  keyInput.type = show ? 'text' : 'password'
  e.currentTarget.textContent = show ? '숨기기' : '보기'
})

// ---------------------------------------------------------
// 2. 챗봇 대화
// ---------------------------------------------------------
const chatLog = $('#chatLog')
const chatForm = $('#chatForm')
const chatInput = $('#chatInput')
const sendBtn = $('#sendBtn')
const endChatBtn = $('#endChatBtn')
const endHint = $('#endHint')
const turnBadge = $('#turnBadge')

function addMessage(role, text) {
  const row = document.createElement('div')
  row.className = `msg ${role}`
  if (role === 'assistant') {
    const avatar = document.createElement('span')
    avatar.className = 'avatar'
    avatar.textContent = '🌻'
    row.append(avatar)
  }
  const bubble = document.createElement('div')
  bubble.className = 'bubble'
  bubble.textContent = text // textContent로 넣어 HTML 삽입 방지
  row.append(bubble)
  chatLog.append(row)
  chatLog.scrollTop = chatLog.scrollHeight
  return row
}

function addTyping() {
  const row = addMessage('assistant', '')
  row.classList.add('typing')
  row.querySelector('.bubble').innerHTML = '<span></span><span></span><span></span>'
  return row
}

function addNotice(text) {
  const p = document.createElement('p')
  p.className = 'chat-notice'
  p.textContent = text
  chatLog.append(p)
  chatLog.scrollTop = chatLog.scrollHeight
}

function updateChatUI() {
  const { userTurns, waiting, submitting, chatEnded } = state
  const reachedMax = userTurns >= MAX_TURNS
  const locked = waiting || submitting || reachedMax || chatEnded

  turnBadge.textContent = `대화 ${userTurns} / ${MAX_TURNS}`
  chatInput.disabled = locked
  sendBtn.disabled = locked
  endChatBtn.disabled = waiting || submitting || userTurns < MIN_TURNS
  endChatBtn.classList.toggle('pulse', reachedMax && !waiting && !submitting)

  if (reachedMax) {
    chatInput.placeholder = '대화를 모두 나눴어요. 이제 제출해 주세요!'
    endHint.textContent = '대화를 모두 마쳤어요. 아래 버튼을 눌러 오늘의 이야기를 제출해요.'
  } else if (userTurns < MIN_TURNS) {
    endHint.textContent = `최소 ${MIN_TURNS}번 이야기를 나누면 대화를 끝낼 수 있어요. (${userTurns}/${MIN_TURNS})`
  } else {
    endHint.textContent = `원하면 대화를 끝내고 제출할 수 있어요. (최대 ${MAX_TURNS}번까지 대화 가능)`
  }
}

function startChat() {
  setStep('chat')
  if (state.history.length === 0) {
    state.history.push({ role: 'assistant', content: GREETING })
    addMessage('assistant', GREETING)
  }
  updateChatUI()
  chatInput.focus()
}

async function sendMessage() {
  const text = chatInput.value.trim()
  if (!text || state.waiting || state.userTurns >= MAX_TURNS) return

  if (!state.chatStartedAt) state.chatStartedAt = new Date()
  state.userTurns += 1
  state.history.push({ role: 'user', content: text })
  const userRow = addMessage('user', text)
  chatInput.value = ''
  autoResize()

  state.waiting = true
  updateChatUI()
  const typing = addTyping()

  try {
    const reply = await getChatReply(state.apiKey, state.history, state.userTurns)
    typing.remove()
    state.history.push({ role: 'assistant', content: reply })
    addMessage('assistant', reply)
  } catch (err) {
    // 실패하면 방금 보낸 말을 되돌려서 다시 보낼 수 있게 함
    typing.remove()
    userRow.remove()
    state.history.pop()
    state.userTurns -= 1
    chatInput.value = text
    addNotice(`⚠️ ${err.message}`)
    if (err.status === 401) {
      sessionStorage.removeItem(KEY_STORAGE)
    }
  } finally {
    state.waiting = false
    updateChatUI()
    if (!chatInput.disabled) chatInput.focus()
  }
}

function autoResize() {
  chatInput.style.height = 'auto'
  chatInput.style.height = `${Math.min(chatInput.scrollHeight, 160)}px`
}

chatForm.addEventListener('submit', (e) => {
  e.preventDefault()
  sendMessage()
})

chatInput.addEventListener('keydown', (e) => {
  // Enter: 보내기 / Shift+Enter: 줄바꿈 / 한글 조합 중 Enter는 무시
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    sendMessage()
  }
})
chatInput.addEventListener('input', autoResize)

// ---------------------------------------------------------
// 3. 대화 끝내기 → 바로 제출
// ---------------------------------------------------------
endChatBtn.addEventListener('click', async () => {
  if (state.userTurns < MIN_TURNS || state.waiting || state.submitting) return
  // 대화 시간은 버튼을 누른 순간까지로 기록 (확인 창에서 머문 시간 제외)
  const chatEndedAt = new Date()
  if (!confirm('대화를 끝내고 오늘의 이야기를 제출할까요?\n제출하면 수정할 수 없어요.')) return

  state.submitting = true
  state.chatEnded = true
  state.chatEndedAt = chatEndedAt
  endChatBtn.textContent = '제출하는 중…'
  updateChatUI()

  try {
    await submitActivity({
      user: state.user,
      conversation: state.history,
      userTurns: state.userTurns,
      chatStartedAt: state.chatStartedAt,
      chatEndedAt,
    })
    setStep('done')
  } catch (err) {
    alert(`제출하지 못했어요. 다시 시도해 주세요.\n${err.message}`)
    // 실패하면 다시 제출할 수 있도록 되돌림 (최대 횟수 전이면 대화도 이어갈 수 있음)
    state.chatEnded = false
    state.chatEndedAt = null
  } finally {
    state.submitting = false
    endChatBtn.textContent = 'Chatbot과의 대화 끝내고 제출하기'
    updateChatUI()
  }
})

// ---------------------------------------------------------
// 시작 — 로그인한 사용자만 이용 가능
// ---------------------------------------------------------
$('#logoutBtn').addEventListener('click', async () => {
  if (state.history.length > 1 && !confirm('로그아웃하면 지금까지의 활동이 사라져요. 로그아웃할까요?')) return
  sessionStorage.removeItem(KEY_STORAGE)
  await signOut(auth)
})

let started = false
onAuthStateChanged(auth, (user) => {
  if (!user) {
    // 로그인하지 않았으면 메인 페이지로 돌려보냄
    location.replace('/')
    return
  }

  state.user = user
  $('#userName').textContent = user.displayName || '이름 없음'
  $('#userEmail').textContent = user.email ?? ''
  const photo = $('#userPhoto')
  if (user.photoURL) {
    photo.src = user.photoURL
    photo.hidden = false
  }
  $('#userBox').hidden = false
  document.body.classList.remove('auth-loading')

  if (started) return
  started = true
  setStep('key')
  const savedKey = sessionStorage.getItem(KEY_STORAGE)
  if (savedKey) {
    keyInput.value = savedKey
    checkKey(savedKey)
  }
})
