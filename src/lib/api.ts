import { setBrand, type Brand } from '@/lib/brand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * 서버(server/index.ts)와 이야기하기.
 * 웹은 같은 주소의 쿠키로, iOS·Android 앱은 저장해 둔 토큰으로 로그인을 유지한다.
 */
const WEB = Platform.OS === 'web';
const TOKEN = 'hapchiapp:token';

/** 서버 주소. 웹은 같은 주소라 비어 있다. */
export function API_ROOT(): string {
	if (WEB) return '';

	const url = process.env.EXPO_PUBLIC_API_URL;
	if (url) return url.replace(/\/$/, '');

	// 개발: Metro가 /api를 wrangler dev로 넘겨준다 (metro.config.js).
	const host = __DEV__ ? Constants.expoConfig?.hostUri : null;
	if (host) return `http://${host}`;

	throw new Error('EXPO_PUBLIC_API_URL에 서버 주소를 넣어 주세요.');
}

export class ApiError extends Error {
	constructor(
		/** 0: 서버에 닿지 못함 */
		public status: number,
		message: string,
		public code?: string,
	) {
		super(message);
	}
}

/** 로그인은 했지만 역할과 이름을 아직 정하지 않음 (카카오로 처음 로그인) */
export const hasNoProfile = (error: unknown) =>
	error instanceof ApiError && error.code === 'NO_PROFILE';

export const isSignedOut = (error: unknown) =>
	error instanceof ApiError && error.status === 401;

export const messageOf = (error: unknown) =>
	error instanceof Error ? error.message : '문제가 생겼어요.';

export async function api<T = { ok: true }>(
	path: string,
	options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: object } = {},
): Promise<T> {
	const { body, method = body ? 'POST' : 'GET' } = options;
	const headers: Record<string, string> = {};

	if (body) headers['Content-Type'] = 'application/json';

	if (!WEB) {
		const token = await AsyncStorage.getItem(TOKEN);
		if (token) headers.Authorization = `Bearer ${token}`;
	}

	const url = `${API_ROOT()}/api${path}`;
	let res: Response;

	try {
		res = await fetch(url, {
			method,
			headers,
			body: body ? JSON.stringify(body) : undefined,
			credentials: WEB ? 'same-origin' : 'omit',
		});
	} catch {
		throw new ApiError(0, '인터넷 연결을 확인해 주세요.');
	}

	const data = await res.json().catch(() => null);

	if (!res.ok) {
		throw new ApiError(
			res.status,
			res.status === 429
				? '잠시 후 다시 시도해 주세요.'
				: (data?.error ?? '서버에 문제가 생겼어요.'),
			data?.code,
		);
	}

	return data as T;
}

export type Role = 'teacher' | 'student';

export type Me = {
	id: string;
	role: Role;
	name: string | null;
	/** 연락용 이메일. 적지 않았으면 로그인 이메일, 그것도 없으면 null */
	email: string | null;
	/** 로그인에 쓰는 이메일. 카카오로 가입한 사람은 null */
	login_email: string | null;
	/** 내 자격증 사진을 저장한 시각. 없으면 null */
	certificate: string | null;
	phone: string | null;
	foot_size: string | null;
	level: string | null;
	memo: string | null;
	/** 웹 알림을 켤 때 쓰는 서버의 공개 키. 서버에 설정이 없으면 null */
	push_key: string | null;
	/** 강사 가입을 승인하는 사람 */
	is_admin: boolean;
	/** 관리자의 승인을 기다리는 역할 변경 */
	role_request: Role | null;
	/** 학생이면 null (화면을 바꿔 본 관리자는 approved) */
	teacher_status: 'pending' | 'approved' | 'rejected' | null;
	instructor_agency: string | null;
	instructor_no: string | null;
	/** 관리자의 확인을 기다리는 협회 */
	waiting_agencies: string | null;
	/** 내(학생이면 선생님의) 단체. null: 정하지 않음, 없음: 아직 선생님이 없는 학생 */
	brand?: Brand | null;
};

/** 로그인한 사람의 첫 화면. 승인 전의 강사는 기다리는 화면으로 간다. */
export const homeOf = (me: Me) =>
	me.role === 'student'
		? '/student'
		: me.teacher_status === 'approved'
			? '/teacher'
			: '/auth/pending';

export async function getMe() {
	const me = await api<Me>('/me');

	// 선생님이 아직 없는 학생은 설치할 때 본 단체를 그대로 둔다.
	if (me.brand !== undefined) setBrand(me.brand);
	return me;
}

export async function signIn(email: string, password: string, role: Role) {
	const { token } = await api<{ token: string }>('/auth/sign-in/email', {
		// callbackURL: 아직 인증 전이면 다시 보내는 메일의 버튼이 돌아올 곳
		body: { email, password, callbackURL: `/auth/login?role=${role}` },
	});

	if (!WEB) await AsyncStorage.setItem(TOKEN, token);
}

export type Providers = { email: boolean; kakao: boolean };

export async function getProviders(): Promise<Providers> {
	const { email, kakao } = await api<Providers>('/providers');

	// 카카오는 웹에서만 된다. iOS·Android 앱은 로그인하고 앱으로 돌아오는 길이 따로 필요하다.
	return { email, kakao: kakao && WEB };
}

/** 카카오 로그인 화면으로 떠난다. 돌아오면 auth/welcome이 이어받는다. */
export async function signInWithKakao(role: Role) {
	const { url } = await api<{ url: string }>('/auth/sign-in/social', {
		body: {
			provider: 'kakao',
			callbackURL: `/auth/welcome?role=${role}`,
			errorCallbackURL: `/auth/login?role=${role}`,
		},
	});

	window.location.assign(url);
}

export async function signOut() {
	await api('/auth/sign-out', { body: {} });

	if (!WEB) await AsyncStorage.removeItem(TOKEN);
}
