import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { getMe, messageOf } from '@/lib/api';
import {
	answerWebPush,
	keepWebPush,
	turnOffWebPush,
	turnOnWebPush,
	useWebPush,
	useWebPushAsked,
} from '@/lib/webPush';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

const TEXT = {
	off: '일정 요청과 승인 소식을 이 기기에서 바로 받을 수 있어요.',
	on: '이 기기에서 알림을 받고 있어요.',
	blocked:
		'알림이 막혀 있어요. 브라우저나 휴대폰 설정에서 이 사이트의 알림을 허용해 주세요.',
	install:
		'아이폰과 아이패드에서는 홈 화면에 추가한 앱에서만 알림을 켤 수 있어요.',
	unsupported: '이 브라우저는 알림을 지원하지 않아요.',
};

/** 웹 전용. ask: 홈에서 아직 답하지 않은 사람에게 한 번만 물어본다. 아니면 설정 화면의 스위치. */
export function WebPushCard({ ask = false }: { ask?: boolean }) {
	const state = useWebPush();
	const asked = useWebPushAsked();
	const [account, setAccount] = useState<{ id: string; key: string | null }>();
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (Platform.OS !== 'web') return;

		getMe()
			.then((me) => {
				setAccount({ id: me.id, key: me.push_key });
				if (me.push_key) keepWebPush(me.push_key, me.id);
			})
			.catch(() => {});
	}, []);

	if (Platform.OS !== 'web' || !account) return null;
	if (ask && (asked || state !== 'off' || !account.key)) return null;

	const { id, key } = account;

	const toggle = async () => {
		if (busy || !key) return;
		setBusy(true);

		try {
			if (state === 'on') await turnOffWebPush();
			else await turnOnWebPush(key, id);
			answerWebPush();
		} catch (error) {
			Alert.alert('알림을 바꾸지 못했어요', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	return (
		<View style={styles.card}>
			<Text style={styles.title}>🔔 알림</Text>
			<Text style={styles.text}>
				{key ? TEXT[state] : '알림이 아직 준비되지 않았어요.'}
			</Text>

			{key && (state === 'on' || state === 'off') ? (
				<View style={styles.buttons}>
					{ask ? (
						<Pressable
							role="button"
							style={[styles.button, styles.quiet]}
							onPress={answerWebPush}>
							<Text style={[styles.buttonText, styles.quietText]}>
								괜찮아요
							</Text>
						</Pressable>
					) : null}

					<Pressable
						role="button"
						style={[styles.button, state === 'on' && styles.quiet]}
						disabled={busy}
						onPress={() => void toggle()}>
						<Text style={[styles.buttonText, state === 'on' && styles.quietText]}>
							{busy ? '바꾸는 중...' : state === 'on' ? '알림 끄기' : '알림 받기'}
						</Text>
					</Pressable>
				</View>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 14,
		padding: 18,
		marginBottom: 12,
		borderWidth: 1,
		borderColor: P.line,
	},
	title: {
		fontSize: 16,
		fontWeight: '600',
		color: P.ink,
	},
	text: {
		marginTop: 6,
		fontSize: 14,
		lineHeight: 21,
		fontWeight: '400',
		color: P.muted,
	},
	buttons: {
		flexDirection: 'row',
		gap: 8,
		marginTop: 12,
	},
	button: {
		flex: 1,
		height: 44,
		borderRadius: 12,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	quiet: {
		backgroundColor: P.tint,
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 14,
		fontWeight: '700',
	},
	quietText: {
		color: P.ink,
	},
});
