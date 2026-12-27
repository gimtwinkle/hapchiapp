import { getTrial } from '@/lib/trial';

export const AGENCIES = ['AIDA', 'PSA', 'SSI', '기타'];

/** 협회 하나의 강사 자격. photo는 JPEG의 base64 */
export type Credential = { agency: string; no: string; photo?: string };

/** 여러 협회를 한 줄로. 서버가 저장하는 모양과 같다. */
export const joinCredentials = (list: Credential[]) => ({
	agency: list.map(({ agency }) => agency).join(', '),
	instructorNo:
		list.length === 1
			? list[0].no.trim()
			: list.map(({ agency, no }) => `${agency} ${no.trim()}`).join(' / '),
});

/** 저장된 한 줄을 다시 협회별로 나눈다. 사진은 남아 있지 않다. */
export function splitCredentials(
	agency: string | null,
	instructorNo: string | null,
): Credential[] {
	const agencies = agency ? agency.split(', ') : [];
	if (agencies.length === 1) return [{ agency: agencies[0], no: instructorNo ?? '' }];

	const numbers = (instructorNo ?? '').split(' / ');
	return agencies.map((name) => ({
		agency: name,
		no:
			numbers
				.find((number) => number.startsWith(`${name} `))
				?.slice(name.length + 1) ?? '',
	}));
}

/** 빠진 것이 있으면 알려줄 말, 다 채웠으면 null. 가입 시험에서는 사진이 없어도 된다. */
export function missingCredential(list: Credential[], withPhoto = true) {
	if (!list.length) return '협회를 하나 이상 골라 주세요.';

	for (const { agency, no, photo } of list) {
		if (!no.trim()) return `${agency} 강사번호를 입력해 주세요.`;
		if (withPhoto && !photo && !getTrial()) {
			return `${agency} 자격증 사진을 올려 주세요.`;
		}
	}
	return null;
}
