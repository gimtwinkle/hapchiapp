import { Alert } from '@/lib/alert';
import { api } from '@/lib/api';
import { Platform } from 'react-native';

/**
 * 관리자가 보낸 강사 초대(/?invite=<token>). 카카오 로그인을 다녀와도 남아 있도록 이 기기에 적어 두고,
 * 강사로 가입할 때 함께 보낸다 (server/index.ts의 redeemInvite).
 */
const KEY = 'hapchiapp:teacher-invite';

export function savedTeacherInvite(): string | undefined {
	if (Platform.OS !== 'web') return undefined;

	try {
		return localStorage.getItem(KEY) ?? undefined;
	} catch {
		return undefined;
	}
}

export function clearTeacherInvite() {
	if (Platform.OS !== 'web') return;

	try {
		localStorage.removeItem(KEY);
	} catch {}
}

/** 초대 링크로 열었고 아직 쓸 수 있으면 적어 두고 true */
export async function openTeacherInvite(): Promise<boolean> {
	if (Platform.OS !== 'web') return false;

	const token = new URLSearchParams(window.location.search).get('invite');
	if (!token) return false;

	const { valid } = await api<{ valid: boolean }>(
		`/teacher-invites/${encodeURIComponent(token)}`,
	).catch(() => ({ valid: false }));

	if (!valid) {
		clearTeacherInvite();
		Alert.alert(
			'쓸 수 없는 초대 링크예요',
			'이미 다른 강사가 가입했거나 잘못된 링크예요. 새 링크를 받거나, 그냥 가입하면 관리자가 확인하고 승인해요.',
		);
		return false;
	}

	try {
		localStorage.setItem(KEY, token);
	} catch {}
	return true;
}
