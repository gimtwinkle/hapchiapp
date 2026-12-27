import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** 웹앱을 홈 화면에 설치하기. 앱(iOS·Android)에서는 항상 "이미 앱"으로 본다. */

/** Chrome, Edge, 삼성 인터넷은 이 이벤트로 설치 창을 띄울 수 있게 해 준다. */
type InstallPrompt = Event & {
	prompt: () => Promise<unknown>;
};

let offer: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

if (Platform.OS === 'web' && typeof window !== 'undefined') {
	window.addEventListener('beforeinstallprompt', (event) => {
		event.preventDefault(); // 설치 버튼을 눌렀을 때 보여준다
		offer = event as InstallPrompt;
		tell();
	});
	window.addEventListener('appinstalled', () => {
		offer = null;
		installed = true;
		tell();
	});
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => void listeners.delete(listener);
};

export const runsAsApp = () =>
	Platform.OS !== 'web' ||
	installed ||
	window.matchMedia('(display-mode: standalone)').matches ||
	(navigator as Navigator & { standalone?: boolean }).standalone === true;

export const useIsApp = () =>
	useSyncExternalStore(subscribe, runsAsApp, () => true);

export const useCanPrompt = () =>
	useSyncExternalStore(
		subscribe,
		() => offer !== null,
		() => false,
	);

export async function promptInstall() {
	const current = offer;
	if (!current) return;
	offer = null; // 한 번만 쓸 수 있다
	await current.prompt();
	tell();
}

/** 설치 창을 띄울 수 없는 브라우저에서 보여줄 안내. 컴퓨터에서는 null. */
export function installGuide(): string | null {
	const ua = navigator.userAgent;

	if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(ua)) {
		return '지금 화면에서는 설치할 수 없어요. 메뉴에서 "다른 브라우저로 열기"를 선택해 Safari나 Chrome으로 열어 주세요.';
	}

	// iPadOS Safari는 자신을 Mac이라고 소개하지만, Mac에는 터치 화면이 없다.
	if (
		/iPhone|iPad|iPod/.test(ua) ||
		(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
	) {
		return '브라우저의 공유 버튼을 누른 뒤 "홈 화면에 추가"를 선택해 주세요.';
	}

	if (/Android/.test(ua)) {
		return '브라우저 메뉴에서 "홈 화면에 추가" 또는 "앱 설치"를 선택해 주세요.';
	}

	return null;
}
