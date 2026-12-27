-- DTOD Dive — Cloudflare D1 표.
-- `npm run db:migrate:local`(이 컴퓨터)과 `npm run db:migrate`(Cloudflare)로 만든다.

-- ---------- 로그인 (Better Auth) ----------

create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null);

create table "session" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);

create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);

create index "session_userId_idx" on "session" ("userId");

create index "account_userId_idx" on "account" ("userId");

create index "verification_identifier_idx" on "verification" ("identifier");

-- ---------- 앱 ----------
-- 시각은 ISO 문자열(UTC), 참/거짓은 0/1.

create table profiles (
  id text primary key references "user" ("id") on delete cascade,
  role text not null check (role in ('teacher', 'student')),
  name text,
  phone text,
  foot_size text,
  level text,
  memo text,
  push_token text, -- iOS·Android 앱의 Expo 푸시 토큰
  instructor_agency text,
  instructor_no text,
  instructor_verified integer not null default 0,
  instructor_verification_status text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index profiles_role_name on profiles (role, name);

create table courses (
  id text primary key,
  code text not null,
  name text not null,
  organization text,
  course_type text not null,
  required_sta text,
  required_dyn text,
  required_cwt text,
  required_rescue text,
  required_tow text,
  prerequisite text,
  is_active integer not null default 1,
  sort_order integer not null default 0
);

create table course_tasks (
  id text primary key,
  course_id text not null references courses (id) on delete cascade,
  title text not null,
  description text,
  target_value text,
  sort_order integer not null default 0
);
create index course_tasks_course on course_tasks (course_id);

-- 학생이 선생님께 보낸 등록 요청
create table teacher_requests (
  id text primary key,
  student_id text not null references profiles (id) on delete cascade,
  teacher_id text not null references profiles (id) on delete cascade,
  course_id text not null references courses (id),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (student_id, teacher_id)
);
create index teacher_requests_teacher on teacher_requests (teacher_id, status);

create table teacher_students (
  id text primary key,
  teacher_id text not null references profiles (id) on delete cascade,
  student_id text not null references profiles (id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (teacher_id, student_id)
);
create index teacher_students_student on teacher_students (student_id);

create table student_tasks (
  id text primary key,
  student_id text not null references profiles (id) on delete cascade,
  teacher_id text not null references profiles (id) on delete cascade,
  course_id text not null references courses (id),
  course_task_id text not null references course_tasks (id),
  status text not null default 'todo' check (status in ('todo', 'pending_approval', 'done')),
  checked_at text,
  approval_requested_at text,
  approved_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (student_id, teacher_id, course_task_id)
);
create index student_tasks_teacher on student_tasks (teacher_id, status);

create table pools (
  id text primary key,
  area text not null,
  city text,
  name text not null,
  max_depth real
);

create table pool_sessions (
  id text primary key,
  pool_id text not null references pools (id) on delete cascade,
  session_number integer not null,
  session_name text not null,
  start_time text,
  end_time text,
  day_type text not null default 'all' check (day_type in ('all', 'weekday', 'weekend', 'holiday')),
  is_active integer not null default 1,
  note text
);
create index pool_sessions_pool on pool_sessions (pool_id);

create table teacher_pools (
  id text primary key,
  teacher_id text not null references profiles (id) on delete cascade,
  pool_id text not null references pools (id) on delete cascade,
  is_main integer not null default 0,
  can_freediving integer not null default 1,
  can_mermaid integer not null default 0,
  can_scuba integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (teacher_id, pool_id)
);

create table schedule_requests (
  id text primary key,
  student_id text not null references profiles (id) on delete cascade,
  teacher_id text not null references profiles (id) on delete cascade,
  pool_id text not null references pools (id),
  lesson_type text not null check (lesson_type in ('freediving', 'mermaid', 'scuba')),
  requested_date text not null,
  requested_session_id text,
  requested_session text,
  requested_start_time text,
  requested_end_time text,
  memo text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  approved_at text,
  rejected_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index schedule_requests_teacher on schedule_requests (teacher_id, status);

-- 승인된 일정
create table lessons (
  id text primary key,
  schedule_request_id text not null unique references schedule_requests (id) on delete cascade,
  teacher_id text not null references profiles (id) on delete cascade,
  student_id text not null references profiles (id) on delete cascade,
  pool_id text not null references pools (id),
  lesson_type text not null,
  lesson_date text not null,
  start_time text,
  end_time text,
  status text not null default 'scheduled',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 웹 알림을 받는 기기. 브라우저(또는 설치한 웹앱)마다 한 줄이고, 거기서 로그인한 사람의 것이다.
create table push_subs (
  endpoint text primary key,
  user_id text not null references "user" ("id") on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index push_subs_user on push_subs (user_id);
