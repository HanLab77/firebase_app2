// =========================================================
// 교사 모니터링 페이지 (teacherMonitor.html)
// 관리자 UID로 로그인한 경우에만 접근 가능, 그 외에는 메인으로 이동
//
// 왼쪽: 관리자 정보 · 날짜 필터(체크박스) · 제출 목록(삭제 버튼)
// 가운데: 선택한 기록의 챗봇 대화
// 오른쪽: 선택한 기록의 활동 정보
// =========================================================
import './styles.css'
import './admin.css'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { collection, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore'
import { deleteObject, ref } from 'firebase/storage'
import { auth, db, isAdmin, storage } from './firebaseConfig.js'
import { SUBMISSIONS } from './submission.js'

const $ = (sel) => document.querySelector(sel)

// ---------------------------------------------------------
// 상태
// ---------------------------------------------------------
const state = {
  submissions: [], // 전체 제출 기록 (최신순)
  selectedDates: new Set(), // 'YYYY-MM-DD'
  selectedId: null,
  search: '',
}

// ---------------------------------------------------------
// 유틸
// ---------------------------------------------------------
/** 간단한 DOM 생성 도우미 (textContent로 넣어 HTML 삽입 방지) */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v
    else if (k === 'text') node.textContent = v
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v)
    else node.setAttribute(k, v)
  }
  node.append(...children.filter((c) => c != null))
  return node
}

const pad = (n) => String(n).padStart(2, '0')
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeText = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

function dateLabel(key) {
  const [y, m, d] = key.split('-').map(Number)
  const day = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return `${y}. ${m}. ${d}. (${day})`
}

function durationText(sec) {
  if (sec == null) return '-'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m ? `${m}분 ${s}초` : `${s}초`
}

function toDate(ts) {
  if (!ts) return null
  return typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts)
}

// ---------------------------------------------------------
// 데이터 불러오기 (실시간)
// ---------------------------------------------------------
function subscribeSubmissions() {
  const q = query(collection(db, SUBMISSIONS), orderBy('submittedAt', 'desc'))
  let firstLoad = true
  onSnapshot(
    q,
    (snap) => {
      state.submissions = snap.docs.map((d) => {
        const data = d.data()
        const at = toDate(data.submittedAt) ?? toDate(data.createdAt) ?? new Date(0)
        return { id: d.id, ...data, at, dateKey: dateKey(at) }
      })

      // 처음 불러왔을 때는 가장 최근 날짜를 자동으로 선택
      if (firstLoad && state.submissions.length) {
        state.selectedDates.add(state.submissions[0].dateKey)
      }
      firstLoad = false

      // 데이터가 사라진 날짜는 선택에서 제거
      const keys = new Set(state.submissions.map((s) => s.dateKey))
      for (const k of state.selectedDates) if (!keys.has(k)) state.selectedDates.delete(k)
      // 선택했던 기록이 삭제되었으면 화면 비우기
      if (state.selectedId && !state.submissions.some((s) => s.id === state.selectedId)) {
        state.selectedId = null
        renderDetail(null)
      }

      renderDates()
      renderList()
    },
    (err) => {
      console.error(err)
      const msg =
        err.code === 'permission-denied'
          ? '데이터를 읽을 권한이 없어요. Firestore 보안 규칙의 관리자 UID를 확인해 주세요.'
          : `데이터를 불러오지 못했어요. (${err.code ?? err.message})`
      $('#dateList').replaceChildren(el('p', { class: 'side-empty error', text: msg }))
    },
  )
}

// ---------------------------------------------------------
// 왼쪽: 날짜 체크박스
// ---------------------------------------------------------
function renderDates() {
  const counts = new Map()
  for (const s of state.submissions) counts.set(s.dateKey, (counts.get(s.dateKey) ?? 0) + 1)

  const list = $('#dateList')
  if (counts.size === 0) {
    list.replaceChildren(el('p', { class: 'side-empty', text: '아직 제출된 기록이 없어요.' }))
    return
  }

  const items = [...counts.entries()].map(([key, count]) => {
    const input = el('input', { type: 'checkbox', value: key })
    input.checked = state.selectedDates.has(key)
    input.addEventListener('change', () => {
      if (input.checked) state.selectedDates.add(key)
      else state.selectedDates.delete(key)
      renderList()
    })
    return el(
      'label',
      { class: 'date-item' },
      input,
      el('span', { class: 'date-text', text: dateLabel(key) }),
      el('span', { class: 'date-count', text: count }),
    )
  })
  list.replaceChildren(...items)
}

$('#selectAllDates').addEventListener('click', () => {
  state.submissions.forEach((s) => state.selectedDates.add(s.dateKey))
  renderDates()
  renderList()
})

$('#clearDates').addEventListener('click', () => {
  state.selectedDates.clear()
  renderDates()
  renderList()
})

// ---------------------------------------------------------
// 왼쪽: 제출 목록
// ---------------------------------------------------------
$('#nameSearch').addEventListener('input', (e) => {
  state.search = e.target.value.trim().toLowerCase()
  renderList()
})

function renderList() {
  const list = $('#submissionList')
  const visible = state.submissions.filter(
    (s) =>
      state.selectedDates.has(s.dateKey) &&
      (!state.search ||
        (s.name ?? '').toLowerCase().includes(state.search) ||
        (s.email ?? '').toLowerCase().includes(state.search)),
  )
  $('#submissionCount').textContent = visible.length

  if (state.selectedDates.size === 0) {
    list.replaceChildren(el('li', { class: 'side-empty', text: '날짜를 선택하면 제출 기록이 나타나요.' }))
    return
  }
  if (visible.length === 0) {
    list.replaceChildren(el('li', { class: 'side-empty', text: '조건에 맞는 기록이 없어요.' }))
    return
  }

  list.replaceChildren(
    ...visible.map((s) => {
      const label = `${s.name || '이름 없음'} (${s.dateKey}, ${timeText(s.at)})`
      return el(
        'li',
        { class: `submission-item${s.id === state.selectedId ? ' selected' : ''}` },
        el(
          'button',
          { type: 'button', class: 'submission-main', title: s.email ?? '', onclick: () => selectSubmission(s.id) },
          el('span', { class: 'submission-avatar', text: (s.name || '?').slice(0, 1) }),
          el('span', { class: 'submission-label', text: label }),
        ),
        el('button', {
          type: 'button',
          class: 'delete-btn',
          title: '삭제',
          'aria-label': `${label} 삭제`,
          text: '🗑',
          onclick: (e) => deleteSubmission(s, e.currentTarget),
        }),
      )
    }),
  )
}

function selectSubmission(id) {
  state.selectedId = id
  renderList()
  renderDetail(state.submissions.find((s) => s.id === id) ?? null)
}

// ---------------------------------------------------------
// 삭제 (Firestore 문서, 예전 기록에 그림이 있으면 Storage 파일도 함께)
// ---------------------------------------------------------
async function deleteSubmission(s, button) {
  const label = `${s.name || '이름 없음'} (${s.dateKey}, ${timeText(s.at)})`
  if (!confirm(`${label} 기록을 삭제할까요?\n대화 내용이 모두 지워지며 되돌릴 수 없어요.`)) return

  button.disabled = true
  try {
    // 그림 그리기 기능이 있던 시기의 기록은 Storage에 그림 파일이 남아 있으므로 정리
    if (s.imagePath) {
      try {
        await deleteObject(ref(storage, s.imagePath))
      } catch (err) {
        if (err.code !== 'storage/object-not-found') throw err
      }
    }
    await deleteDoc(doc(db, SUBMISSIONS, s.id))
    // 화면 갱신은 onSnapshot이 자동으로 처리
  } catch (err) {
    console.error(err)
    const msg =
      err.code === 'permission-denied' || err.code === 'storage/unauthorized'
        ? '삭제 권한이 없어요. 보안 규칙을 확인해 주세요.'
        : err.message
    alert(`삭제하지 못했어요.\n${msg}`)
    button.disabled = false
  }
}

// ---------------------------------------------------------
// 가운데 · 오른쪽: 상세 보기
// ---------------------------------------------------------
function emptyState(emoji, text) {
  return el('div', { class: 'panel-empty' }, el('div', { class: 'panel-empty-emoji', text: emoji }), el('p', { text }))
}

function renderDetail(s) {
  const conversation = $('#conversation')
  const meta = $('#meta')
  const infoEmpty = $('#infoEmpty')

  if (!s) {
    $('#chatSubtitle').textContent = ''
    conversation.replaceChildren(emptyState('💬', '왼쪽 목록에서 학생의 기록을 선택해 주세요.'))
    meta.hidden = true
    infoEmpty.hidden = false
    return
  }

  // 대화 내용
  $('#chatSubtitle').textContent = `${s.name || '이름 없음'} · ${s.dateKey} ${timeText(s.at)}`
  const messages = (s.conversation ?? []).map((m) =>
    el(
      'div',
      { class: `t-msg ${m.role === 'user' ? 'user' : 'bot'}` },
      el('span', { class: 't-who', text: m.role === 'user' ? s.name || '학생' : '🌻 마음이' }),
      el('div', { class: 't-bubble', text: m.content }),
    ),
  )
  conversation.replaceChildren(...(messages.length ? messages : [emptyState('💬', '대화 기록이 없어요.')]))
  conversation.scrollTop = 0

  // 활동 정보
  const started = toDate(s.chatStartedAt)
  const rows = [
    ['이름', s.name || '-'],
    ['이메일', s.email || '-'],
    ['대화 시작', started ? `${dateKey(started)} ${timeText(started)}` : '-'],
    ['제출 시각', `${s.dateKey} ${timeText(s.at)}`],
    ['대화 횟수', s.userTurns != null ? `${s.userTurns}회` : '-'],
    ['대화 시간', durationText(s.chatDurationSec)],
  ]
  meta.replaceChildren(...rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]))
  meta.hidden = false
  infoEmpty.hidden = true
}

// ---------------------------------------------------------
// 시작 — 관리자만 접근 가능
// ---------------------------------------------------------
$('#logoutBtn').addEventListener('click', () => signOut(auth))

let started = false
onAuthStateChanged(auth, (user) => {
  if (!isAdmin(user)) {
    location.replace('/')
    return
  }

  $('#userName').textContent = user.displayName || '선생님'
  $('#userEmail').textContent = user.email ?? ''
  if (user.photoURL) {
    $('#userPhoto').src = user.photoURL
    $('#userPhoto').hidden = false
  }
  document.body.classList.remove('auth-loading')

  if (started) return
  started = true
  subscribeSubmissions()
})
