import { Platform } from 'react-native';

/** 학생 홈에서 순서를 바꿀 수 있는 영역. 여기 적힌 순서가 기본이다. */
export const SECTIONS = {
	deal: '🔥 이번 주 강사 할인 특가',
	tour: '✈️ 투어 공지',
	certificate: '🪪 내 자격증',
	teacher: '👨‍🏫 내 선생님',
	tuition: '💳 과정 수업료',
	schedule: '📅 내 일정 신청',
	task: '🎯 수행 과제',
} as const;

export type Section = keyof typeof SECTIONS;

// 자격증 버튼은 웹에만 있다.
export const DEFAULT_ORDER = (Object.keys(SECTIONS) as Section[]).filter(
	(name) => name !== 'certificate' || Platform.OS === 'web',
);

/** 저장한 순서를 지금 있는 영역에 맞춘다. 나중에 새로 생긴 영역은 기본 자리에 끼운다. */
export function orderOf(saved: string[]): Section[] {
	const order = [...new Set(saved)].filter((name): name is Section =>
		(DEFAULT_ORDER as string[]).includes(name),
	);
	DEFAULT_ORDER.forEach((name, index) => {
		if (!order.includes(name)) order.splice(index, 0, name);
	});
	return order;
}
