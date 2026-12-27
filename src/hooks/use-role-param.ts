import { useHydrated } from '@/hooks/use-hydrated';
import type { Role } from '@/lib/api';
import { useLocalSearchParams } from 'expo-router';

/** 주소의 ?role= 값. 없으면 학생 */
export function useRoleParam(): Role {
	const { role } = useLocalSearchParams<{ role?: Role }>();
	const hydrated = useHydrated();

	return hydrated && role === 'teacher' ? 'teacher' : 'student';
}
