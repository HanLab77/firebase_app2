// =========================================================
// Chatbot — OpenAI API를 브라우저에서 직접 호출
// =========================================================

const API_BASE = 'https://api.openai.com/v1'

/** 사용할 모델 (GPT-5 계열 경량 모델). 필요하면 'gpt-5-nano' 등으로 바꿔도 됩니다. */
export const MODEL = 'gpt-5-mini'

/** 학생 발화 기준 최소/최대 대화 횟수 */
export const MIN_TURNS = 3
export const MAX_TURNS = 7

/** 챗봇 첫인사 (API 호출 없이 화면에 바로 표시) */
export const GREETING =
  '안녕하세요! 저는 오늘 하루 이야기를 들어줄 마음이예요 🌻\n오늘 학교 공부는 어땠어요? 기억에 남는 수업이나 순간이 있었나요?'

// ---------------------------------------------------------
// 프롬프트 (세부 내용은 나중에 조절)
// ---------------------------------------------------------
export const SYSTEM_PROMPT = `
너는 중·고등학생의 하루 이야기를 따뜻하게 들어주는 친구 같은 상담 도우미 "마음이"야.

[역할]
- 학생이 오늘 학교 공부와 학교생활에서 느낀 감정을 스스로 돌아보고 표현하도록 돕는다.
- 사회정서학습(자기 인식, 자기 관리, 관계 기술)을 자연스럽게 돕는다.

[대화 방식]
- 부드럽고 다정한 존댓말을 쓴다.
- 한 번에 2~3문장 정도로 짧게 답하고, 질문은 한 번에 하나만 한다.
- 먼저 학생의 말과 감정을 공감하고 인정해 준 뒤, 생각을 조금 더 이어갈 수 있는 열린 질문을 한다.
- 평가하거나 훈계하지 않고, 진단하지 않는다.
- 마크다운 문법(*, #, - 목록 등)은 쓰지 않는다.

[안전]
- 학생이 자해, 극단적 선택, 폭력·학대 피해 등 위험 신호를 보이면 공감한 뒤,
  담임 선생님이나 믿을 수 있는 어른에게 꼭 이야기하도록 권하고,
  청소년상담전화 1388(24시간)을 안내한다.
`.trim()

/** 학생의 몇 번째 발화인지에 따라 대화 흐름을 안내하는 추가 지시 */
function turnGuide(userTurn) {
  if (userTurn >= MAX_TURNS) {
    return `지금은 학생의 ${userTurn}번째(마지막) 답변이야. 더 이상 질문하지 말고, 오늘 나눈 이야기를 한두 문장으로 따뜻하게 정리해 주고, 이야기해 줘서 고맙다는 인사와 함께 대화를 마무리해.`
  }
  if (userTurn >= MIN_TURNS) {
    return `지금은 학생의 ${userTurn}번째 답변이야(최대 ${MAX_TURNS}번). 대화가 자연스럽게 마무리될 수 있도록 이끌어도 좋아. 학생은 원하면 언제든 대화를 끝내고 제출할 수 있어.`
  }
  return `지금은 학생의 ${userTurn}번째 답변이야. 오늘 하루에 대해 조금 더 이야기를 이어갈 수 있도록 공감하고 질문해 줘.`
}

// ---------------------------------------------------------
// API 호출
// ---------------------------------------------------------
function headers(apiKey) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  }
}

async function toError(res) {
  let detail = ''
  try {
    const data = await res.json()
    detail = data?.error?.message ?? ''
  } catch {
    /* 응답 본문 없음 */
  }
  const messages = {
    401: 'API Key가 올바르지 않아요. 다시 확인해 주세요.',
    403: '이 API Key로는 해당 모델을 사용할 수 없어요.',
    404: `'${MODEL}' 모델을 찾을 수 없어요. 계정에서 사용 가능한 모델인지 확인해 주세요.`,
    429: '요청이 너무 많거나 사용 한도를 넘었어요. 잠시 후 다시 시도해 주세요.',
  }
  const err = new Error(messages[res.status] ?? `요청 중 문제가 생겼어요. (${res.status})`)
  err.status = res.status
  err.detail = detail
  return err
}

/** API Key가 유효하고 지정한 모델을 쓸 수 있는지 확인 */
export async function verifyApiKey(apiKey) {
  const res = await fetch(`${API_BASE}/models/${MODEL}`, { headers: headers(apiKey) })
  if (!res.ok) throw await toError(res)
}

/**
 * 챗봇 답변 받기
 * @param {string} apiKey
 * @param {{role:'user'|'assistant', content:string}[]} history  첫인사를 포함한 지금까지의 대화
 * @param {number} userTurn  방금 보낸 학생 발화가 몇 번째인지
 */
export async function getChatReply(apiKey, history, userTurn) {
  const res = await fetch(`${API_BASE}/chat/completions`, {
    method: 'POST',
    headers: headers(apiKey),
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'system', content: turnGuide(userTurn) },
        ...history,
      ],
      reasoning_effort: 'low',
      max_completion_tokens: 2000,
    }),
  })
  if (!res.ok) throw await toError(res)

  const data = await res.json()
  const text = data.choices?.[0]?.message?.content?.trim()
  if (!text) throw new Error('답변을 받지 못했어요. 다시 보내 주세요.')
  return text
}
