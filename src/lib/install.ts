import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** 웹앱을 홈 화면에 설치하기. 앱(iOS·Android)에서는 항상 "이미 앱"으로 본다. */

/** Chrome, Edge, 삼성 인터넷은 이 이벤트로 설치 창을 띄울 수 있게 해 준다. */
type InstallPrompt = Event & {
	prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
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

/** 설치했으면 true */
export async function promptInstall(): Promise<boolean> {
	const current = offer;
	if (!current) return false;
	offer = null; // 한 번만 쓸 수 있다
	const { outcome } = await current.prompt();
	tell();
	return outcome === 'accepted';
}

export type InstallOn = "inapp" | "ipad" | "iphone" | "android" | "mac-safari" | "desktop";

/** 여기서 어떤 설치 방법을 알려줄지 */
export function installOn(): InstallOn {
	const ua = navigator.userAgent;
	// 다른 앱 안의 브라우저에서는 설치할 수 없다
	if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(ua)) return "inapp";
	if (/iPhone|iPod/.test(ua)) return "iphone";
	// iPadOS Safari는 자신을 Mac이라고 소개하지만, Mac에는 터치 화면이 없다.
	if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ipad";
	if (/Android/.test(ua)) return "android";
	if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua)) return "mac-safari";
	return "desktop";
}

/**
 * 아이폰과 아이패드: 처음 누를 버튼이 어디에 있는지.
 * 아이폰 Safari 26은 아래 주소 왼쪽의 세 줄 버튼 안, 그 전에는 아래 막대 가운데, 아이폰 Chrome은 위쪽 주소의 왼쪽이다.
 */
export type AppleBrowser = "safari26" | "safari" | "chrome" | "top" | "other";

export function appleBrowser(): AppleBrowser {
	const ua = navigator.userAgent;
	if (installOn() === "ipad") return /FxiOS|EdgiOS|OPT\/|Whale/.test(ua) ? "other" : "top";
	if (/CriOS/.test(ua)) return "chrome";
	// iOS 버전은 고정된 값이 적혀 있어서 Safari의 버전을 본다.
	const safari = !/FxiOS|EdgiOS|OPT\/|Whale|SamsungBrowser|DuckDuckGo|GSA\//.test(ua) && /Version\/(\d+)[\d.]* .*Safari/.exec(ua);
	if (!safari) return "other";
	return Number(safari[1]) >= 26 ? "safari26" : "safari";
}

/** 카카오톡 안에서: 휴대폰의 브라우저로 여는 주소. 다른 곳에서는 null */
export const outOfKakao = (url: string) =>
	/KAKAOTALK/i.test(navigator.userAgent) ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}` : null;
