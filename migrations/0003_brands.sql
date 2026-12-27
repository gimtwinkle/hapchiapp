-- 선생님 단체의 이름과 아이콘. /o/<code>에서 설치하면 이 이름과 아이콘의 앱이 된다.
create table brands (
  teacher_id text primary key references profiles (id) on delete cascade,
  code text not null unique, -- 주소에 쓰는 짧은 글자. 한 번 정해지면 바뀌지 않는다.
  name text not null,
  icon blob, -- 512x512 PNG. 없으면 기본 아이콘
  updated_at text not null
);
