const TYPES: Record<string, string> = {
	freediving: '프리다이빙',
	mermaid: '머메이드',
	scuba: '스쿠버',
};

/** 선생님이 직접 적은 일정 */
export type TeacherEvent = {
	id: string;
	title: string;
	start_date: string;
	end_date: string;
	start_time: string | null;
	memo: string | null;
	/** 최대 인원. 없으면 신청을 받지 않는 일정 */
	capacity: number | null;
	pool_id: string | null;
	pool_name: string | null;
	lesson_type: string | null;
	/** 선생님이 마감했다 */
	closed: boolean;
	/** 자리를 잡은 학생 수 */
	taken: number;
	/** 휴무. 학생이 이 기간을 고를 수 없다 */
	is_off: boolean;
	/** 지금 신청할 수 있다 */
	open: boolean;
	/** 내 신청의 id. 학생에게만 온다 */
	my_request: string | null;
};

export const lessonType = (type: string) => TYPES[type] ?? type;

/** 2027-03-04 → 3월 4일 (목) */
export const dayName = (date: string) =>
	new Date(`${date}T00:00:00Z`).toLocaleDateString('ko-KR', {
		timeZone: 'UTC',
		month: 'long',
		day: 'numeric',
		weekday: 'short',
	});

export const timeRange = (start: string | null, end: string | null) =>
	start && end
		? `${start.slice(0, 5)}~${end.slice(0, 5)}`
		: (start?.slice(0, 5) ?? '시간 협의');
