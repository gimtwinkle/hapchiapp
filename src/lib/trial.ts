import { router, type Href } from 'expo-router';
import { useSyncExternalStore } from 'react';
import type { Role } from '@/lib/api';
import { recommendPush } from '@/lib/pushPrompt';

/**
 * 가입 화면 시험: 관리자가 로그인한 채로 가입 과정을 처음부터 눌러 본다.
 * 켜져 있는 동안 가입 화면들은 서버에 저장하지 않고 다음 화면으로만 넘어간다.
 * 메모리에만 있어서 새로고침하면 꺼진다. 가입 화면을 벗어나도 꺼진다(app/_layout.tsx).
 */
type Applicant = { name: string; agency: string; instructorNo: string };
type Trial = {
	/** 끝내면 돌아갈 화면 */
	from: Href;
	/** 시험으로 적어 본 강사 정보. 승인 대기 화면에 보여준다. */
	applicant?: Applicant;
};

let trial: Trial | null = null;
const listeners = new Set<() => void>();

const set = (next: Trial | null) => {
	trial = next;
	listeners.forEach((listener) => listener());
};

export const getTrial = () => trial;

export const useTrial = () =>
	useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		getTrial,
		() => null,
	);

export function startTrial(from: Href) {
	set({ from });
	router.push('/');
}

export const stopTrial = () => {
	if (trial) set(null);
};

/** 가입을 마친 사람이 볼 화면으로 넘어간다. 강사는 승인을 기다리는 화면이다. */
export function finishTrialSignup(role: Role, applicant?: Applicant) {
	// 가입한 사람에게 뜨는 창도 보여준다. 시험이라 실제로 켜지는 않는다.
	recommendPush(role, () => {});

	if (role === 'student') {
		router.replace('/student');
		return;
	}

	if (trial) set({ ...trial, applicant });
	router.replace('/auth/pending');
}
