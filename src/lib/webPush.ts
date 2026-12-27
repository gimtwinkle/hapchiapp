import { api } from '@/lib/api';
import { runsAsApp } from '@/lib/install';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * 웹 알림 (Web Push; server/notify.ts, public/sw.js).
 * 아이폰과 아이패드는 홈 화면에 설치한 웹앱에서만 켤 수 있다.
 */
export type WebPushState =
	| 'off'
	| 'on'
	/** 브라우저(또는 폰) 설정에서 이 사이트의 알림을 막아 둠 */
	| 'blocked'
	/** 아이폰, 아이패드: 설치한 뒤에 */
	| 'install'
	| 'unsupported';

/** 이 기기에서 알림을 켠 사람의 id */
const KEY = 'hapchiapp:push';
/** 홈 화면의 물음에 답했는지 */
const ASKED = 'hapchiapp:push-asked';
/** 가입한 뒤 알림을 권하는 창을 보여줬는지. 뒤에 사람과 역할이 붙는다. */
const PROMPTED = 'hapchiapp:push-prompted:';

const read = (key: string) => {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
};
const write = (key: string, value: string | null) => {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {}
};

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

function current(): WebPushState {
	if (Platform.OS !== 'web') return 'unsupported';

	if (
		!(
			'serviceWorker' in navigator &&
			'PushManager' in window &&
			'Notification' in window
		)
	) {
		const ua = navigator.userAgent;
		const apple =
			/iPhone|iPad|iPod/.test(ua) ||
			(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

		return apple && !runsAsApp() ? 'install' : 'unsupported';
	}

	if (Notification.permission === 'denied') return 'blocked';

	return Notification.permission === 'granted' && read(KEY) ? 'on' : 'off';
}

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	if (Platform.OS !== 'web') return () => void listeners.delete(listener);

	document.addEventListener('visibilitychange', listener); // 설정에서 돌아왔을 때
	return () => {
		listeners.delete(listener);
		document.removeEventListener('visibilitychange', listener);
	};
};

export const useWebPush = () =>
	useSyncExternalStore(subscribe, current, () => 'unsupported' as const);

export const useWebPushAsked = () =>
	useSyncExternalStore(
		subscribe,
		() => Platform.OS !== 'web' || read(ASKED) !== null,
		() => true,
	);

export function answerWebPush() {
	write(ASKED, '1');
	tell();
}

export const webPushState = current;

/** 이 기기에서 이 사람에게 이 역할로 처음 권하는 것이면 true. 다음부터는 false */
export function firstPushPrompt(userId: string, role: string) {
	const key = `${PROMPTED}${role}:${userId}`;
	if (read(key)) return false;
	write(key, '1');
	return true;
}

function bytes(b64: string): Uint8Array<ArrayBuffer> {
	const raw = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
	const out = new Uint8Array(raw.length);
	for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
	return out;
}

const same = (a: ArrayBuffer | null, b: Uint8Array) => {
	const x = a && new Uint8Array(a);
	return !!x && x.length === b.length && x.every((v, i) => v === b[i]);
};

async function register(serverKey: string) {
	const sw = await navigator.serviceWorker.register('/sw.js', {
		updateViaCache: 'none',
	});
	await navigator.serviceWorker.ready;

	const key = bytes(serverKey);
	let sub = await sw.pushManager.getSubscription();

	if (sub && !same(sub.options.applicationServerKey, key)) {
		await sub.unsubscribe(); // 예전 서버 키로 만든 것
		sub = null;
	}

	sub ??= await sw.pushManager.subscribe({
		userVisibleOnly: true,
		applicationServerKey: key,
	});

	const { endpoint, keys } = sub.toJSON();
	await api('/push', { body: { endpoint, keys } });
}

/** 꼭 버튼을 누른 바로 그때 불러야 한다. 그래야 브라우저가 권한을 물어볼 수 있다. */
export async function turnOnWebPush(serverKey: string, userId: string) {
	const answer = await Notification.requestPermission();

	try {
		if (answer !== 'granted') return;
		await register(serverKey);
		write(KEY, userId);
	} finally {
		tell();
	}
}

/** 로그아웃하기 전에도: 이 기기로 그 사람의 소식이 더는 오지 않게 한다. */
export async function turnOffWebPush() {
	if (Platform.OS !== 'web' || !read(KEY)) return;

	const sw = await navigator.serviceWorker?.getRegistration('/');
	const sub = await sw?.pushManager.getSubscription();

	if (sub) {
		await api('/push', {
			method: 'DELETE',
			body: { endpoint: sub.endpoint },
		}).catch(() => {});
		await sub.unsubscribe().catch(() => {});
	}

	write(KEY, null);
	tell();
}

let kept = '';
/** 앱을 켤 때 한 번: 브라우저가 이 기기의 주소를 바꿨을 수 있다. */
export function keepWebPush(serverKey: string, userId: string) {
	if (kept === userId || current() !== 'on') return;
	kept = userId;

	// 다른 사람이 로그인했다: 그 사람이 직접 다시 켠다.
	const job =
		read(KEY) === userId ? register(serverKey) : turnOffWebPush();
	job.catch(() => {});
}

/** 웹앱이 열려 있을 때 알림을 누르면 그 화면으로 간다. */
export function followWebPush(): () => void {
	const sw = Platform.OS === 'web' ? navigator.serviceWorker : undefined;
	if (!sw) return () => {};

	const go = (event: MessageEvent) => {
		const to = (event.data as { open?: unknown } | null)?.open;
		if (typeof to === 'string' && /^\/(?!\/)/.test(to)) {
			window.location.assign(to);
		}
	};

	sw.addEventListener('message', go);
	sw.startMessages();
	return () => sw.removeEventListener('message', go);
}
