-- 특가 상품과 투어 공지의 사진. photo_id는 사진의 주소이고, 사진을 바꾸면 새로 만든다.
alter table promotions add column photo_id text;
alter table promotions add column photo blob; -- JPEG
create unique index promotions_photo on promotions (photo_id) where photo_id is not null;
