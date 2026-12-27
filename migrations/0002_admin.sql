-- 관리자: 강사 가입을 승인한다. 앱에서는 바꿀 수 없고 D1에서 직접 정한다(CLOUDFLARE.md).
alter table profiles add column is_admin integer not null default 0;
