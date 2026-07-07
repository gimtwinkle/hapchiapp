export type Level = 'AIDA1' | 'AIDA2' | 'AIDA3' | 'AIDA4';

export type TaskCategory =
	| '이론'
	| '숨참기'
	| '잠영'
	| '수심'
	| '안전'
	| '기타';

export type TaskTemplate = {
	id: string;
	level: Level;
	category: TaskCategory;
	title: string;
	description?: string;
	required?: boolean;
};

export const defaultTaskTemplates: TaskTemplate[] = [
	// AIDA1
	{
		id: 'aida1-theory-1',
		level: 'AIDA1',
		category: '이론',
		title: '프리다이빙 기본 개념 이해',
		required: true,
	},
	{
		id: 'aida1-safety-1',
		level: 'AIDA1',
		category: '안전',
		title: '버디 시스템 이해',
		required: true,
	},
	{
		id: 'aida1-breath-1',
		level: 'AIDA1',
		category: '숨참기',
		title: 'Static 1분 이상',
		required: true,
	},
	{
		id: 'aida1-dynamic-1',
		level: 'AIDA1',
		category: '잠영',
		title: 'Dynamic 25m',
		required: true,
	},

	// AIDA2
	{
		id: 'aida2-theory-1',
		level: 'AIDA2',
		category: '이론',
		title: '압력평형 기본 이해',
		required: true,
	},
	{
		id: 'aida2-breath-1',
		level: 'AIDA2',
		category: '숨참기',
		title: 'Static 2분 이상',
		required: true,
	},
	{
		id: 'aida2-dynamic-1',
		level: 'AIDA2',
		category: '잠영',
		title: 'Dynamic 40m',
		required: true,
	},
	{
		id: 'aida2-depth-1',
		level: 'AIDA2',
		category: '수심',
		title: 'CWT 16m',
		required: true,
	},

	// AIDA3
	{
		id: 'aida3-theory-1',
		level: 'AIDA3',
		category: '이론',
		title: '레스큐 이론 이해',
		required: true,
	},
	{
		id: 'aida3-breath-1',
		level: 'AIDA3',
		category: '숨참기',
		title: 'Static 2분 45초 이상',
		required: true,
	},
	{
		id: 'aida3-dynamic-1',
		level: 'AIDA3',
		category: '잠영',
		title: 'Dynamic 55m',
		required: true,
	},
	{
		id: 'aida3-depth-1',
		level: 'AIDA3',
		category: '수심',
		title: 'CWT 24m',
		required: true,
	},
	{
		id: 'aida3-safety-1',
		level: 'AIDA3',
		category: '안전',
		title: '레스큐 시나리오 수행',
		required: true,
	},

	// AIDA4
	{
		id: 'aida4-theory-1',
		level: 'AIDA4',
		category: '이론',
		title: '고급 생리학 이해',
		required: true,
	},
	{
		id: 'aida4-breath-1',
		level: 'AIDA4',
		category: '숨참기',
		title: 'Static 3분 30초 이상',
		required: true,
	},
	{
		id: 'aida4-dynamic-1',
		level: 'AIDA4',
		category: '잠영',
		title: 'Dynamic 70m',
		required: true,
	},
	{
		id: 'aida4-depth-1',
		level: 'AIDA4',
		category: '수심',
		title: 'CWT 32m',
		required: true,
	},
	{
		id: 'aida4-safety-1',
		level: 'AIDA4',
		category: '안전',
		title: '고급 구조 시나리오 수행',
		required: true,
	},
];

export const getTasksByLevel = (level: Level) => {
	return defaultTaskTemplates.filter((task) => task.level === level);
};
