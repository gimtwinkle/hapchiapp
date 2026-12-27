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
	start && end ? `${start.slice(0, 5)}~${end.slice(0, 5)}` : '시간 협의';
