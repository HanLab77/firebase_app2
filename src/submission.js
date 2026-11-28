// =========================================================
// 학생 활동 제출 — 대화 기록을 Firestore에 저장
// =========================================================
//
// Firestore: submissions/{문서ID}
//   uid, name, email
//   conversation        [{ role: 'assistant' | 'user', content }]  (첫인사 포함 전체 대화)
//   userTurns           학생이 보낸 메시지 수
//   chatStartedAt       첫 메시지를 보낸 시각
//   chatEndedAt         'Chatbot과의 대화 끝내고 제출하기'를 누른 시각
//   submittedAt         제출 시각 (= chatEndedAt)
//   chatDurationSec     챗봇과의 대화 시간(초)
//   createdAt           서버 기록 시각

import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db } from './firebaseConfig.js'

export const SUBMISSIONS = 'submissions'

const seconds = (from, to) => Math.max(0, Math.round((to - from) / 1000))

const ERROR_MESSAGES = {
  'permission-denied': '저장 권한이 없어요. Firestore 보안 규칙을 확인해 주세요.',
  unauthenticated: '로그인이 풀렸어요. 다시 로그인해 주세요.',
  unavailable: '인터넷 연결이 불안정해요. 잠시 후 다시 시도해 주세요.',
}

/**
 * @param {object} p
 * @param {import('firebase/auth').User} p.user
 * @param {{role:string, content:string}[]} p.conversation
 * @param {number} p.userTurns
 * @param {Date} p.chatStartedAt
 * @param {Date} p.chatEndedAt
 */
export async function submitActivity({ user, conversation, userTurns, chatStartedAt, chatEndedAt }) {
  try {
    const docRef = await addDoc(collection(db, SUBMISSIONS), {
      uid: user.uid,
      name: user.displayName ?? '',
      email: user.email ?? '',
      conversation: conversation.map(({ role, content }) => ({ role, content })),
      userTurns,
      chatStartedAt,
      chatEndedAt,
      submittedAt: chatEndedAt,
      chatDurationSec: seconds(chatStartedAt, chatEndedAt),
      createdAt: serverTimestamp(),
    })
    return { id: docRef.id }
  } catch (err) {
    console.error('[제출 실패]', err)
    throw new Error(ERROR_MESSAGES[err.code] ?? err.message ?? '알 수 없는 오류가 생겼어요.')
  }
}
