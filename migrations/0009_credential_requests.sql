-- 관리자의 확인을 기다리는 협회별 강사 자격. 승인하거나 거절하면 사진과 함께 지운다.
-- 승인받은 협회와 번호는 profiles의 instructor_agency, instructor_no에 남는다.
create table credential_requests (
  user_id text not null references profiles (id) on delete cascade,
  agency text not null,
  instructor_no text not null,
  image blob, -- JPEG. 초대로 가입하려던 사람만 비어 있을 수 있다
  created_at text not null,
  primary key (user_id, agency)
);
