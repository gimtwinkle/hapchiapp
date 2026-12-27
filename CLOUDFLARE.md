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
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put EMAIL_FROM
   ```
   - 메일은 resend.com에서 보내는 도메인을 인증해야 다른 사람에게 갈 수 있어요. `EMAIL_FROM`은 `DTOD Dive <login@내도메인>`처럼 적어요.
   - 메일 값이 없으면 배포된 앱에서 가입할 수 없어요.
   - VAPID 키를 나중에 바꾸면 모두의 알림이 꺼져요.
3. `npm run deploy:web` — 처음 배포할 때 D1이 만들어지고 `wrangler.jsonc`에 `database_id`가 채워져요.
4. 처음 한 번, 그리고 `migrations/`에 파일이 늘 때마다 `npm run db:migrate`
5. 처음 한 번 `npm run db:seed` (기본 과정 AIDA 1~4와 과제)
6. 배포 주소가 `wrangler.jsonc`의 `APP_URL`과 다르면 고치고 다시 배포해요. 내 도메인을 연결했다면 `AUTH_HOSTS`에도 추가해요.

## 풀장과 과정 넣기
풀장은 처음에 비어 있어요. 넣기 전에는 일정 요청을 할 수 없어요.

CSV를 SQL로 바꿔서 넣어요. 표는 `pools`, `pool_sessions`, `courses`, `course_tasks`가 돼요. 풀장을 먼저, 그 풀장의 이용 시간을 다음에 넣어요.
```
node scripts/csv-to-sql.mjs pools pools.csv > pools.sql
npx wrangler d1 execute hapchiapp --remote --file pools.sql
```
- `pools.csv`의 첫 줄: `id,area,city,name,max_depth`
- `pool_sessions.csv`의 첫 줄: `id,pool_id,session_number,session_name,start_time,end_time,day_type,is_active,note`
- Supabase에서 내려받은 CSV도 그대로 쓸 수 있어요. 예전 과정을 가져온다면 `db:seed`는 하지 마세요. 과정이 두 벌 생겨요.

## iOS·Android 앱
앱을 빌드하기 전에 `.env`의 `EXPO_PUBLIC_API_URL`에 배포 주소를 넣어요. 개발 중에는 비워 둬도 돼요.

## 확인하기
- `npm run check:server`: 서버 타입 검사
- `npm run preview:web`: 배포할 때와 똑같이 빌드해서 `http://localhost:8787`에서 실행
