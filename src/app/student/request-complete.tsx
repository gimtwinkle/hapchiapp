import { P } from '@/constants/palette';
import { useHydrated } from '@/hooks/use-hydrated';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function RequestCompletePage() {
	const { teacherName } = useLocalSearchParams<{ teacherName?: string }>();

	const hydrated = useHydrated();

	return (
		<View style={styles.container}>
			<Text style={styles.emoji}>💌</Text>
			<Text style={styles.title}>등록 요청을 보냈어요!</Text>

			<Text style={styles.desc}>
				{hydrated && teacherName ? `${teacherName} ` : ''}선생님이 요청을 확인할
				때까지 기다려 주세요.{'\n'}
				결과는 학생 홈에서 볼 수 있고, 알림을 켜 두면 바로 알려드려요.
			</Text>

			<Pressable
				style={styles.button}
				onPress={() => router.replace('/student')}>
				<Text style={styles.buttonText}>학생 홈으로 가기</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: P.mist,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 24,
	},
	emoji: {
		fontSize: 64,
		marginBottom: 16,
	},
	title: {
		fontSize: 26,
		fontWeight: '600',
		color: P.ink,
		textAlign: 'center',
	},
	desc: {
		marginTop: 14,
		fontSize: 16,
		color: P.muted,
		textAlign: 'center',
		lineHeight: 24,
	},
	button: {
		marginTop: 34,
		backgroundColor: P.teal,
		paddingVertical: 16,
		paddingHorizontal: 24,
		borderRadius: 14,
	},
	buttonText: {
		color: '#fff',
		fontSize: 16,
		fontWeight: '600',
	},
});
