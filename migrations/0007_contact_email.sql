-- 본인이 적은 연락용 이메일. 로그인에 쓰는 이메일("user".email)과 다르고, 본인 것인지 확인하지 않는다.
alter table profiles add column contact_email text;
