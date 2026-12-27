-- 선생님이 적은 일정에 최대 인원을 정하면 학생이 신청할 수 있는 수업이 된다.
alter table teacher_events add column capacity integer; -- 비어 있으면 신청을 받지 않는 일정
alter table teacher_events add column pool_id text references pools (id);
alter table teacher_events add column lesson_type text;
alter table teacher_events add column is_off integer not null default 0; -- 휴무. 학생이 이 기간을 고를 수 없다
alter table teacher_events add column closed_at text; -- 정원이 차기 전에 선생님이 마감한 시각

alter table schedule_requests add column event_id text references teacher_events (id) on delete set null;
alter table lessons add column event_id text references teacher_events (id) on delete set null;
create index schedule_requests_event on schedule_requests (event_id);
create index lessons_event on lessons (event_id);
