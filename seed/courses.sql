-- 기본 과정과 과제 (src/data/tasks.ts의 내용). `npm run db:seed`로 넣는다. 고친 뒤 다시 실행하면 바뀐 내용으로 고쳐진다.
-- 예전 Supabase의 courses, course_tasks를 가져올 거라면 이 파일은 쓰지 않는다(과정이 두 벌 생긴다).

insert into courses (id, code, name, organization, course_type, sort_order, required_sta, required_dyn, required_cwt) values ('aida1', 'AIDA1', 'AIDA 1', 'AIDA', 'freediving', 1, '1분 이상', '25m', null)
  on conflict (id) do update set required_sta = excluded.required_sta, required_dyn = excluded.required_dyn, required_cwt = excluded.required_cwt;
insert into courses (id, code, name, organization, course_type, sort_order, required_sta, required_dyn, required_cwt) values ('aida2', 'AIDA2', 'AIDA 2', 'AIDA', 'freediving', 2, '2분 이상', '40m', '16m')
  on conflict (id) do update set required_sta = excluded.required_sta, required_dyn = excluded.required_dyn, required_cwt = excluded.required_cwt;
insert into courses (id, code, name, organization, course_type, sort_order, required_sta, required_dyn, required_cwt) values ('aida3', 'AIDA3', 'AIDA 3', 'AIDA', 'freediving', 3, '2분 45초 이상', '55m', '24m')
  on conflict (id) do update set required_sta = excluded.required_sta, required_dyn = excluded.required_dyn, required_cwt = excluded.required_cwt;
insert into courses (id, code, name, organization, course_type, sort_order, required_sta, required_dyn, required_cwt) values ('aida4', 'AIDA4', 'AIDA 4', 'AIDA', 'freediving', 4, '3분 30초 이상', '70m', '32m')
  on conflict (id) do update set required_sta = excluded.required_sta, required_dyn = excluded.required_dyn, required_cwt = excluded.required_cwt;

insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida1-theory-1', 'aida1', '프리다이빙 기본 개념 이해', '이론', null, 1)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida1-safety-1', 'aida1', '버디 시스템 이해', '안전', null, 2)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida1-breath-1', 'aida1', 'Static', '숨참기', '1분 이상', 3)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida1-dynamic-1', 'aida1', 'Dynamic', '잠영', '25m', 4)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida2-theory-1', 'aida2', '압력평형 기본 이해', '이론', null, 5)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida2-breath-1', 'aida2', 'Static', '숨참기', '2분 이상', 6)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida2-dynamic-1', 'aida2', 'Dynamic', '잠영', '40m', 7)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida2-depth-1', 'aida2', 'CWT', '수심', '16m', 8)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida3-theory-1', 'aida3', '레스큐 이론 이해', '이론', null, 9)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida3-breath-1', 'aida3', 'Static', '숨참기', '2분 45초 이상', 10)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida3-dynamic-1', 'aida3', 'Dynamic', '잠영', '55m', 11)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida3-depth-1', 'aida3', 'CWT', '수심', '24m', 12)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida3-safety-1', 'aida3', '레스큐 시나리오 수행', '안전', null, 13)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida4-theory-1', 'aida4', '고급 생리학 이해', '이론', null, 14)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida4-breath-1', 'aida4', 'Static', '숨참기', '3분 30초 이상', 15)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida4-dynamic-1', 'aida4', 'Dynamic', '잠영', '70m', 16)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida4-depth-1', 'aida4', 'CWT', '수심', '32m', 17)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
insert into course_tasks (id, course_id, title, description, target_value, sort_order) values ('aida4-safety-1', 'aida4', '고급 구조 시나리오 수행', '안전', null, 18)
  on conflict (id) do update set title = excluded.title, target_value = excluded.target_value;
