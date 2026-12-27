-- 승인한 일정 신청의 단계: payment(입금 대기) → paid(입금 확인) → booked(풀장 예약) → confirmed(확정)
-- 승인 전에는 answer(답변 대기)다. 승인한 뒤 취소하면 status는 rejected이고 cancelled_at이 남는다.
alter table schedule_requests add column stage text not null default 'answer';
alter table schedule_requests add column due_at text; -- 입금 기한
alter table schedule_requests add column remind_at text; -- 입금 마감을 알릴 시각. 알리고 나면 비운다
alter table schedule_requests add column fee integer; -- 승인할 때의 풀장 입장료. 비어 있으면 선생님이 정하지 않은 것
alter table schedule_requests add column sent_at text; -- 학생이 입금했다고 알린 시각
alter table schedule_requests add column cancelled_at text;
alter table schedule_requests add column proposed_date text; -- 선생님이 제안한 다른 날짜
alter table schedule_requests add column proposed_time text;
alter table schedule_requests add column proposed_fee integer; -- 제안한 날짜의 입장료
-- 1분마다 기한이 지난 신청을 찾는다.
create index schedule_requests_due on schedule_requests (due_at) where status = 'approved' and stage = 'payment' and sent_at is null;
-- 이 기능이 생기기 전에 승인한 수업은 확정된 것으로 본다.
update schedule_requests set stage = 'confirmed' where status = 'approved';

create table request_memos (
  id text primary key,
  request_id text not null references schedule_requests (id) on delete cascade,
  from_role text not null check (from_role in ('teacher', 'student')),
  text text not null,
  created_at text not null
);
create index request_memos_request on request_memos (request_id, created_at);

alter table profiles add column pay_url text; -- 카카오페이 송금 링크
alter table profiles add column chat_url text; -- 카카오톡 오픈채팅 링크
alter table teacher_pools add column entry_fee integer; -- 평일 입장료
alter table teacher_pools add column weekend_fee integer; -- 비어 있으면 평일과 같다

create table course_fees (
  teacher_id text not null references profiles (id) on delete cascade,
  course_id text not null references courses (id) on delete cascade,
  fee integer not null,
  primary key (teacher_id, course_id)
);

-- 과정을 처음 등록할 때 한 번만 받는 수업료. 한 줄이 있으면 다시 받지 않는다. fee가 0이면 받을 것이 없다.
create table tuitions (
  id text primary key,
  teacher_id text not null references profiles (id) on delete cascade,
  student_id text not null references profiles (id) on delete cascade,
  course_id text not null references courses (id),
  fee integer not null,
  sent_at text,
  paid_at text,
  created_at text not null,
  unique (student_id, teacher_id, course_id)
);
create index tuitions_teacher on tuitions (teacher_id);
-- 이미 시작한 과정은 수업료를 새로 청구하지 않는다.
insert into tuitions (id, teacher_id, student_id, course_id, fee, created_at)
  select lower(hex(randomblob(16))), teacher_id, student_id, course_id, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  from (select teacher_id, student_id, course_id from teacher_requests where status = 'accepted'
        union select teacher_id, student_id, course_id from student_tasks);
