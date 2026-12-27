import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** 단체를 정하지 않았을 때의 앱 이름 (서버: server/brand.ts, public/manifest.json) */
export const APP_NAME = 'hapch, Im ok!';

/** 선생님이 정한 단체 (server/brand.ts) */
export type Brand = {
	code: string;
	name: string;
	/** 아이콘 주소. 없으면 기본 아이콘 */
	icon: string | null;
};

/** 다음에 열 때 로그인 화면부터 단체 이름이 보이도록 기억해 둔다. */
const KEY = 'hapchiapp:brand';
const listeners = new Set<() => void>();

function saved(): Brand | null {
	if (Platform.OS !== 'web' || typeof window === 'undefined') return null;

	try {
		return JSON.parse(localStorage.getItem(KEY) ?? 'null');
	} catch {
		return null;
	}
}

let current = saved();

export function setBrand(brand: Brand | null) {
	if (JSON.stringify(brand) === JSON.stringify(current)) return;
	current = brand;

	if (Platform.OS === 'web') {
		try {
			if (brand) localStorage.setItem(KEY, JSON.stringify(brand));
			else localStorage.removeItem(KEY);
		} catch {}
	}

	listeners.forEach((listener) => listener());
}

export const useBrand = () =>
	useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		() => current,
		() => null,
	);
