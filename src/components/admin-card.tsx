import { api, getMe } from '@/lib/api';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 관리자에게만 보인다: 강사 승인 화면으로 가는 길 */
export function AdminCard() {
	const [count, setCount] = useState<number | null>(null);

	useEffect(() => {
		getMe()
			.then(async (me) => {
				if (me.is_admin) {
					setCount((await api<unknown[]>('/admin/teachers')).length);
				}
			})
			.catch(() => {});
	}, []);

	if (count === null) return null;

	return (
		<Pressable
			role="button"
			style={styles.card}
			onPress={() => router.push('/admin')}>
			<View style={styles.texts}>
				<Text style={styles.title}>🛡️ 강사 승인</Text>
				<Text style={styles.text}>
					{count
						? `승인을 기다리는 강사가 ${count}명 있어요.`
						: '기다리는 강사가 없어요.'}
				</Text>
			</View>
			<Text style={styles.arrow}>›</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	card: {
		flexDirection: 'row',
		alignItems: 'center',
		backgroundColor: '#FFFFFF',
		borderRadius: 18,
		padding: 18,
		marginBottom: 12,
	},
	texts: {
		flex: 1,
	},
	title: {
		fontSize: 16,
		fontWeight: '800',
		color: '#31515C',
	},
	text: {
		marginTop: 6,
		fontSize: 14,
		fontWeight: '600',
		color: '#5F7F8C',
	},
	arrow: {
		fontSize: 26,
		color: '#7A96A3',
	},
});
