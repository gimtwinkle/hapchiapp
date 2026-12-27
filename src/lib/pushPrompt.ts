import { Alert } from '@/lib/alert';
import type { Role } from '@/lib/api';

const TEXT: Record<Role, string> = {
	student:
		'과제 수행이 모두 끝날 때까지는 알림을 켜 두는 걸 추천해요. 과제 승인과 수업 일정 소식을 바로 알려드려요.',
	teacher:
		'학생들의 요청을 놓치지 않고 받아보려면 알림을 켜 주세요. 등록, 과제, 일정 요청이 오면 바로 알려드려요.',
};

/** 가입을 마친 사람에게 알림을 켜라고 권하는 창. install: 먼저 홈 화면에 추가해야 하는 아이폰, 아이패드 */
export const recommendPush = (
	role: Role,
	onYes: () => void,
	install = false,
) =>
	Alert.alert(
		'🔔 알림을 켜 주세요',
		install
			? `${TEXT[role]}\n\n아이폰과 아이패드에서는 홈 화면에 추가한 앱에서 켤 수 있어요.`
			: TEXT[role],
		[
			{ text: '나중에', style: 'cancel' },
			{ text: install ? '추가 방법 보기' : '알림 켜기', onPress: onYes },
		],
	);
