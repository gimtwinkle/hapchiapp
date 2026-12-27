# Cloudflare로 실행하고 배포하기

웹앱과 서버가 Cloudflare Worker 하나에서 돌아가요. Supabase는 더 이상 쓰지 않아요.
- **정적 파일**: Expo가 만든 `dist/`
- **서버**: `server/` (`/api/*`). 누가 무엇을 볼 수 있는지는 모두 `server/index.ts`에서 확인해요.
- **D1**: 데이터베이스. 표는 `migrations/`에 있어요.
- **Better Auth**: 이메일과 비밀번호 로그인
- **Web Push**: 웹 알림

Node 22를 쓰세요. Node 23.5에서는 wrangler가 켜지지 않아요. (`nvm use 22`)

## 내 컴퓨터에서 실행하기
1. 처음 한 번만 비밀값 파일을 만들어요. (`.dev.vars`가 이미 있으면 건너뛰어요.)
   `.dev.vars.example`을 `.dev.vars`로 복사하고 `npm run keys`가 찍어 주는 값을 넣어요.
2. 처음 한 번만 표와 기본 과정을 만들어요.
   ```
   npm run db:migrate:local
   npm run db:seed:local
   ```
3. `npm run dev`를 켜고 `http://localhost:8081`을 열어요.
   - 인증 메일은 실제로 가지 않고, 터미널에 `[인증 메일]`과 함께 주소가 찍혀요. 그 주소를 열면 인증돼요.

## 배포하기
1. `npx wrangler login`
2. 비밀값을 넣어요. `npm run keys`로 **배포용 값을 새로** 만들어 쓰세요.
   ```
   npx wrangler secret put BETTER_AUTH_SECRET
   npx wrangler secret put VAPID_PUBLIC_KEY
   npx wrangler secret put VAPID_PRIVATE_KEY
   npx wrangler secret put KAKAO_CLIENT_ID
   npx wrangler secret put KAKAO_CLIENT_SECRET
   ```
   - 카카오 값을 얻는 방법은 아래 "카카오 로그인"에 있어요.
   - 이메일 가입도 쓰려면 `RESEND_API_KEY`와 `EMAIL_FROM`을 더 넣어요. 없으면 이메일 칸은 나오지 않아요.
   - 메일은 resend.com에서 내 도메인을 인증해야 다른 사람에게 갈 수 있어요. `EMAIL_FROM`은 `hapch <login@내도메인>`처럼 적어요.
   - VAPID 키를 나중에 바꾸면 모두의 알림이 꺼져요.
3. `npm run deploy:web` — 처음 배포할 때 D1이 만들어지고 `wrangler.jsonc`에 `database_id`가 채워져요.
4. 처음 한 번, 그리고 `migrations/`에 파일이 늘 때마다 `npm run db:migrate`
   (이미 쓰고 있는 앱이라면 `deploy:web`보다 먼저 해요.)
5. 처음 한 번 `npm run db:seed` (기본 과정 AIDA 1~4와 과제)
6. 배포 주소가 `wrangler.jsonc`의 `APP_URL`과 다르면 고치고 다시 배포해요. 내 도메인을 연결했다면 `AUTH_HOSTS`에도 추가해요.

## 카카오 로그인
developers.kakao.com에서 앱을 만들고 값을 얻어요.
1. **REST API 키**가 `KAKAO_CLIENT_ID`, 그 키의 **클라이언트 시크릿**이 `KAKAO_CLIENT_SECRET`이에요. 시크릿은 사용 상태로 켜요.
2. [카카오 로그인]을 켜고 Redirect URI에 아래 주소를 등록해요.
   - `https://hapchiapp.whatev.workers.dev/api/auth/callback/kakao`
   - 개발용: `http://localhost:8081/api/auth/callback/kakao`

카카오는 비즈 앱이 아니면 이메일을 주지 않아요. 그래서 처음 로그인하면 역할과 이름을 물어보고, 이메일은 화면에 나오지 않아요.
카카오 로그인은 웹에서만 돼요. iOS·Android 앱에는 버튼이 나오지 않아요.

## 관리자와 강사 승인
강사로 가입하면 관리자가 승인할 때까지 강사 기능을 쓸 수 없고 학생에게도 보이지 않아요.
관리자는 새 신청이 올 때마다 알림을 받고, 홈의 "관리자 승인"(`/admin`)에서 승인하거나 거절해요. 설정에서 신청한 역할 변경(학생↔강사)도 여기서 승인해요. 알림은 그 화면에서 켜요.

관리자는 언제나 선생님이면서 학생이에요. 다른 학생도 관리자를 선생님으로 찾을 수 있어요. 학생 화면에서 자기 이름을 검색해 요청하고 선생님 화면에서 승인하면 혼자서도 양쪽을 시험할 수 있고, `/student`와 `/teacher`를 창 두 개에 함께 열어도 돼요.
홈의 "가입 화면부터 테스트"는 가입 과정을 처음부터 보여줘요. 저장, 로그아웃, 카카오 이동은 하지 않아요.

관리자가 홈의 공유 아이콘에서 "강사 초대"를 고르면 한 명만 쓸 수 있는 링크가 만들어져요. 그 링크로 처음 가입한 강사는 승인 없이 바로 시작하고, 링크는 그 뒤로 쓸 수 없어요.

관리자는 앱에서 정할 수 없어요. 먼저 앱에 가입한 다음 그 사람의 id를 찾아서 지정해요.
```
npx wrangler d1 execute hapchiapp --remote --command "select id, name, role, created_at from profiles"
npx wrangler d1 execute hapchiapp --remote --command "update profiles set is_admin = 1 where id = '찾은 id'"
```

## 앱 이름과 아이콘
기본 이름은 `hapch, Im ok!`이에요. `src/lib/brand.ts`, `server/brand.ts`, `public/manifest.json`, `public/sw.js`에 있고 아이콘은 `public/`에 있어요.
승인된 강사는 홈의 "우리 단체 앱"에서 단체 이름과 로고를 정해요. 그러면 `/o/<코드>` 주소가 생기고, 그 주소에서 설치하면 단체 이름과 로고의 앱이 돼요.
설치한 뒤에 이름이나 로고를 바꾸면 이미 설치한 사람은 지우고 다시 설치해야 할 수 있어요.

## 풀장과 과정 넣기
`npm run db:seed:pools`가 `seed/pools.sql`의 풀장을 넣어요. 풀장을 고치거나 더할 때는 그 파일을 고치고 다시 실행해요.

다른 데이터는 CSV를 SQL로 바꿔서 넣어요. 표는 `pools`, `courses`, `course_tasks`가 돼요.
```
node scripts/csv-to-sql.mjs pools pools.csv > pools.sql
npx wrangler d1 execute hapchiapp --remote --file pools.sql
```
- `pools.csv`의 첫 줄: `id,area,city,name,max_depth`
- Supabase에서 내려받은 CSV도 그대로 쓸 수 있어요. 예전 과정을 가져온다면 `db:seed`는 하지 마세요. 과정이 두 벌 생겨요.

## iOS·Android 앱
앱을 빌드하기 전에 `.env`의 `EXPO_PUBLIC_API_URL`에 배포 주소를 넣어요. 개발 중에는 비워 둬도 돼요.

## 확인하기
- `npm run check:server`: 서버 타입 검사
- `npm run preview:web`: 배포할 때와 똑같이 빌드해서 `http://localhost:8787`에서 실행
