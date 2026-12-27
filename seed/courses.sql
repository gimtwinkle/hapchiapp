-- 기본 과정과 과제 (src/data/tasks.ts의 내용). `npm run db:seed`로 넣는다.
-- 예전 Supabase의 courses, course_tasks를 가져올 거라면 이 파일은 쓰지 않는다(과정이 두 벌 생긴다).

insert or ignore into courses (id, code, name, organization, course_type, sort_order) values ('aida1', 'AIDA1', 'AIDA 1', 'AIDA', 'freediving', 1);
insert or ignore into courses (id, code, name, organization, course_type, sort_order) values ('aida2', 'AIDA2', 'AIDA 2', 'AIDA', 'freediving', 2);
insert or ignore into courses (id, code, name, organization, course_type, sort_order) values ('aida3', 'AIDA3', 'AIDA 3', 'AIDA', 'freediving', 3);
insert or ignore into courses (id, code, name, organization, course_type, sort_order) values ('aida4', 'AIDA4', 'AIDA 4', 'AIDA', 'freediving', 4);

insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida1-theory-1', 'aida1', '프리다이빙 기본 개념 이해', '이론', 1);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida1-safety-1', 'aida1', '버디 시스템 이해', '안전', 2);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida1-breath-1', 'aida1', 'Static 1분 이상', '숨참기', 3);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida1-dynamic-1', 'aida1', 'Dynamic 25m', '잠영', 4);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida2-theory-1', 'aida2', '압력평형 기본 이해', '이론', 5);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida2-breath-1', 'aida2', 'Static 2분 이상', '숨참기', 6);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida2-dynamic-1', 'aida2', 'Dynamic 40m', '잠영', 7);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida2-depth-1', 'aida2', 'CWT 16m', '수심', 8);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida3-theory-1', 'aida3', '레스큐 이론 이해', '이론', 9);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida3-breath-1', 'aida3', 'Static 2분 45초 이상', '숨참기', 10);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida3-dynamic-1', 'aida3', 'Dynamic 55m', '잠영', 11);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida3-depth-1', 'aida3', 'CWT 24m', '수심', 12);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida3-safety-1', 'aida3', '레스큐 시나리오 수행', '안전', 13);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida4-theory-1', 'aida4', '고급 생리학 이해', '이론', 14);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida4-breath-1', 'aida4', 'Static 3분 30초 이상', '숨참기', 15);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida4-dynamic-1', 'aida4', 'Dynamic 70m', '잠영', 16);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida4-depth-1', 'aida4', 'CWT 32m', '수심', 17);
insert or ignore into course_tasks (id, course_id, title, description, sort_order) values ('aida4-safety-1', 'aida4', '고급 구조 시나리오 수행', '안전', 18);
