-- 풀장에 들어갈 때 보여줄 자격증 사진. 본인만 볼 수 있다.
create table certificates (
  user_id text primary key references profiles (id) on delete cascade,
  image blob not null, -- JPEG
  updated_at text not null
);
