-- 관리자가 보내는 강사 초대. 이 링크로 가입한 첫 강사 한 명만 승인 없이 시작하고, 그 뒤로는 쓸 수 없다.
create table teacher_invites (
  token text primary key,
  created_by text not null references profiles (id) on delete cascade,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  used_by text references profiles (id) on delete set null,
  used_at text -- 비어 있으면 아직 쓰지 않은 것. 가입한 사람이 지워져도 남아서 다시 쓸 수 없다.
);
