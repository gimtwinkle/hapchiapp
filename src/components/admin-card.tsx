import { P } from '@/constants/palette';
import { api, getMe } from '@/lib/api';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 관리자에게만 보인다: 승인 화면으로 가는 길 */
export function AdminCard() {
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
		</View>
	);
}

const styles = StyleSheet.create({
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
