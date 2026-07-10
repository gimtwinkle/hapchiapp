import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function RequestCompletePage() {
	const { teacherName } = useLocalSearchParams<{ teacherName?: string }>();

	return (
		<View style={styles.container}>
			<Text style={styles.emoji}>💌</Text>
			<Text style={styles.title}>등록 요청을 보냈어요!</Text>

			<Text style={styles.desc}>
				{teacherName ?? '선생님'}께 앱푸시로 알려드렸어요.{'\n'}
				선생님이 승인하면 알림으로 알려드릴게요.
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
		backgroundColor: '#EAF9FF',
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
		fontWeight: '800',
		color: '#1F4E5F',
		textAlign: 'center',
	},
	desc: {
		marginTop: 14,
		fontSize: 16,
		color: '#5C7C89',
		textAlign: 'center',
		lineHeight: 24,
	},
	button: {
		marginTop: 34,
		backgroundColor: '#34B6D8',
		paddingVertical: 16,
		paddingHorizontal: 24,
		borderRadius: 18,
	},
	buttonText: {
		color: '#fff',
		fontSize: 16,
		fontWeight: '800',
	},
});
