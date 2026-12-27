import { useLocalSearchParams } from 'expo-router';
import { useSyncExternalStore } from 'react';

export type Role = 'teacher' | 'student';

const noSubscription = () => () => {};

/**
 * 주소의 ?role= 값. 미리 만들어 둔 웹 HTML에는 이 값이 없으므로,
 * 웹의 첫 렌더는 HTML과 똑같이 학생으로 그린 뒤 바로 실제 값으로 바꾼다.
 */
export function useRoleParam(): Role {
	const { role } = useLocalSearchParams<{ role?: Role }>();
	const hydrated = useSyncExternalStore(
		noSubscription,
		() => true,
		() => false,
	);

	return hydrated && role === 'teacher' ? 'teacher' : 'student';
}
