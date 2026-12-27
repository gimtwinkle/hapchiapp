-- 풀장 예약을 마치면 바로 확정한다. booked(풀장 예약) 단계는 더 쓰지 않는다.
update schedule_requests set stage = 'confirmed' where stage = 'booked';
