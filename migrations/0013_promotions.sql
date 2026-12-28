-- 선생님이 등록해서 학생 홈에 보이는 것: 할인 특가 상품(deal)과 투어 공지(tour)
create table promotions (
  id text primary key,
  teacher_id text not null references profiles (id) on delete cascade,
  kind text not null check (kind in ('deal', 'tour')),
  title text not null, -- 상품 이름 또는 투어로 가는 곳
  detail text,
  list_price integer, -- 정가. 투어에는 없다
  price integer not null, -- 할인가 또는 투어 가격
  start_date text not null, -- 특가는 노출 기간, 투어는 여행 기간
  end_date text not null,
  hidden_at text, -- 기간이 끝나기 전에 선생님이 내린 시각
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index promotions_teacher on promotions (teacher_id, end_date);

-- 학생이 정한 학생 홈의 영역 순서 (쉼표로 이은 이름). 비어 있으면 기본 순서
alter table profiles add column home_order text;
