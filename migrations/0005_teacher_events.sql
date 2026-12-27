-- 선생님이 시간표에 직접 적는 일정. 학생의 요청에서 생긴 수업(lessons)과 따로 둔다.
create table teacher_events (
  id text primary key,
  teacher_id text not null references profiles (id) on delete cascade,
  title text not null,
  start_date text not null,
  end_date text not null, -- 하루짜리면 start_date와 같다
  start_time text, -- HH:MM
  memo text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index teacher_events_teacher on teacher_events (teacher_id, end_date);

-- 시간표 위에 보이는 안내글
alter table profiles add column timetable_note text;
