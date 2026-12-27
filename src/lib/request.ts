import { dayName, timeRange } from '@/lib/lesson';

/** 일정 신청 한 줄. 서버의 REQUEST_ROW와 같다. */
export type RequestRow = {
	id: string;
	status: 'pending' | 'approved' | 'rejected';
	/** 승인한 뒤의 단계 */
	stage: 'answer' | 'payment' | 'paid' | 'confirmed';
	requested_date: string;
	requested_start_time: string | null;
	requested_end_time: string | null;
	lesson_type: string;
	/** 입금 기한 */
	due_at: string | null;
	/** 학생이 입금했다고 알린 시각 */
	sent_at: string | null;
	cancelled_at: string | null;
	/** 선생님이 제안한 다른 날짜 */
	proposed_date: string | null;
	proposed_time: string | null;
	pool_name: string;
	event_title: string | null;
	memos: number;
	/** 학생에게는 선생님, 선생님에게는 학생 */
	other_name: string | null;
	/** 이 학생의 남은 수행과제 수. 선생님 홈에만 온다 */
	left_tasks?: number;
};

export const STAGES = [
	{ stage: 'answer', label: '답변 대기' },
	{ stage: 'payment', label: '입금 대기' },
	{ stage: 'paid', label: '풀장 예약' },
	{ stage: 'confirmed', label: '확정' },
] as const;

/** 입금했다는 말 없이 기한이 지났다. 1분 안에 자동으로 취소된다. */
export const overdue = (r: RequestRow) =>
	r.status === 'approved' &&
	r.stage === 'payment' &&
	!r.sent_at &&
	!!r.due_at &&
	Date.parse(r.due_at) < Date.now();

/** 입금 기한이 지나 자동으로 취소됐다. */
export const expired = (r: RequestRow) =>
	r.status === 'rejected' &&
	r.stage === 'payment' &&
	!r.sent_at &&
	!!r.cancelled_at &&
	!!r.due_at &&
	r.cancelled_at >= r.due_at;

export function stageLabel(r: RequestRow) {
	if (r.status === 'rejected') return r.cancelled_at ? '취소됨' : '거절됨';
	if (r.status === 'pending') return r.proposed_date ? '날짜 제안' : '답변 대기';
	return STAGES.find(({ stage }) => stage === r.stage)?.label ?? '';
}

/** 선생님이 지금 할 일. 먼저 할 일부터 적는다. */
export const TEACHER_STEPS = [
	'입금 확인할 차례',
	'풀장 예약할 차례',
	'입금 기다리는 중',
	'확정 완료',
] as const;

export const teacherStep = ({
	stage,
	sent_at,
}: {
	stage: RequestRow['stage'];
	sent_at: string | null;
}): (typeof TEACHER_STEPS)[number] =>
	stage === 'confirmed'
		? '확정 완료'
		: stage === 'paid'
			? '풀장 예약할 차례'
			: sent_at
				? '입금 확인할 차례'
				: '입금 기다리는 중';

export const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

/** 12월 30일 (수) 14:20 */
export const dateTime = (iso: string) =>
	new Date(iso).toLocaleString('ko-KR', {
		timeZone: 'Asia/Seoul',
		month: 'long',
		day: 'numeric',
		weekday: 'short',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
	});

export const requestWhen = (r: RequestRow) =>
	`${dayName(r.requested_date)} · ${timeRange(r.requested_start_time, r.requested_end_time)}`;

export const proposalText = (r: RequestRow) =>
	r.proposed_date
		? `${dayName(r.proposed_date)} · ${r.proposed_time ?? '시간 협의'}`
		: '';
