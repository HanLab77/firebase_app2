// =========================================================
// .env의 VITE_ADMIN_UIDS 값을 보안 규칙 파일(firestore.rules, storage.rules)에 채워 넣습니다.
// 보안 규칙은 .env를 읽을 수 없기 때문에, 관리자 UID를 바꾸면 이 스크립트를 실행한 뒤
// 규칙 파일 내용을 Firebase 콘솔에 다시 게시하세요.
//
//   npm run rules:sync
// =========================================================
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const RULE_FILES = ['firestore.rules', 'storage.rules']
const MARKER = '// ADMIN_UIDS'

// .env에서 VITE_ADMIN_UIDS 읽기
const envText = readFileSync(resolve(root, '.env'), 'utf8')
const line = envText.split(/\r?\n/).find((l) => /^\s*VITE_ADMIN_UIDS\s*=/.test(l))
const raw = (line?.split('=').slice(1).join('=') ?? '').trim().replace(/^['"]|['"]$/g, '')
const uids = raw.split(',').map((s) => s.trim()).filter(Boolean)

if (uids.length === 0) {
  console.error('✖ .env에 VITE_ADMIN_UIDS 값이 없어요. 예) VITE_ADMIN_UIDS=UID1,UID2')
  process.exit(1)
}
if (uids.some((u) => !/^[A-Za-z0-9_-]+$/.test(u))) {
  console.error('✖ UID에 사용할 수 없는 문자가 있어요. 쉼표(,)로만 구분했는지 확인해 주세요.')
  process.exit(1)
}

const list = `[${uids.map((u) => `'${u}'`).join(', ')}]`

for (const file of RULE_FILES) {
  const path = resolve(root, file)
  const text = readFileSync(path, 'utf8')
  let replaced = 0
  const next = text
    .split('\n')
    .map((l) => {
      if (!l.includes(MARKER)) return l
      replaced++
      return l.replace(/in \[[^\]]*\]/, `in ${list}`)
    })
    .join('\n')

  if (replaced === 0) {
    console.error(`✖ ${file}에서 '${MARKER}' 표시가 있는 줄을 찾지 못했어요.`)
    process.exit(1)
  }
  writeFileSync(path, next)
  console.log(`✔ ${file}: 관리자 ${uids.length}명 반영`)
}

console.log('\n이제 두 규칙 파일 내용을 Firebase 콘솔에 붙여 넣고 [게시]를 눌러 주세요.')
