import { ResetButton } from '@/components/reset-button';
import { P } from '@/constants/palette';
import { api, getMe } from '@/lib/api';
import { startTrial } from '@/lib/trial';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 관리자에게만 보인다: 승인 화면으로 가는 길, 가입 화면 시험, 내 데이터 초기화 */
export function AdminCard() {
	const path = usePathname();
	const [count, setCount] = useState<number | null>(null);

	useEffect(() => {
		getMe()
			.then(async (me) => {
				if (me.is_admin) {
					setCount((await api<unknown[]>('/admin/requests')).length);
				}
			})
			.catch(() => {});
	}, []);

	if (count === null) return null;

	return (
		<View style={styles.card}>
			<Pressable
				role="button"
				style={styles.link}
				onPress={() => router.push('/admin')}>
				<View style={styles.texts}>
					<Text style={styles.title}>🛡️ 관리자 승인</Text>
					<Text style={styles.text}>
						{count
							? `승인을 기다리는 요청이 ${count}건 있어요.`
							: '기다리는 요청이 없어요.'}
					</Text>
				</View>
				<Text style={styles.arrow}>›</Text>
			</Pressable>

			<Pressable
				role="button"
				style={styles.trial}
				onPress={() => startTrial(path as Href)}>
				<Text style={styles.trialText}>가입 화면부터 테스트</Text>
			</Pressable>

			<ResetButton />
		</View>
	);
}

const styles = StyleSheet.create({
	trial: {
		height: 44,
		marginTop: 14,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	trialText: {
		fontSize: 14,
		fontWeight: '700',
		color: P.ink,
	},
	link: {
		flexDirection: 'row',
		alignItems: 'center',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 14,
		padding: 18,
		marginBottom: 12,
		borderWidth: 1,
		borderColor: P.line,
	},
	texts: {
		flex: 1,
	},
	title: {
		fontSize: 16,
		fontWeight: '600',
		color: P.ink,
	},
	text: {
		marginTop: 6,
		fontSize: 14,
		fontWeight: '400',
		color: P.muted,
	},
	arrow: {
		fontSize: 26,
		color: P.muted,
	},
});
