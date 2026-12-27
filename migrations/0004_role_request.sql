-- 관리자의 승인을 기다리는 역할 변경. 바꾸고 싶은 역할이 들어간다.
alter table profiles add column role_request text check (role_request in ('teacher', 'student'));
