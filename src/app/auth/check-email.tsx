import { useHydrated } from '@/hooks/use-hydrated';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Role = 'teacher' | 'student';

export default function CheckEmailScreen() {
	const { role, email } = useLocalSearchParams<{
		role?: Role;
		email?: string;
	}>();

	const hydrated = useHydrated();
	const validRole: Role = role === 'teacher' ? 'teacher' : 'student';

	return (
		<View style={styles.container}>
			<View style={styles.card}>
				<Text style={styles.emoji}>📧</Text>

				<Text style={styles.title}>인증 메일을 보냈어요</Text>

				<Text style={styles.desc}>
					{hydrated && email ? `${email}\n` : ''}
					메일함에서 인증 버튼을 누른 뒤 로그인해주세요.
				</Text>

				<Pressable
					style={styles.primaryButton}
					onPress={() =>
						router.replace({
							pathname: '/auth/login',
							params: { role: validRole },
						})
					}>
					<Text style={styles.primaryText}>로그인하러 가기</Text>
				</Pressable>

				<Pressable
					style={styles.textButton}
					onPress={() =>
						router.replace({
							pathname: '/auth/signup',
							params: { role: validRole },
						})
					}>
					<Text style={styles.textButtonText}>이메일 다시 입력하기</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		padding: 24,
		justifyContent: 'center',
		backgroundColor: '#EAF8FF',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 32,
		padding: 28,
		alignItems: 'center',
	},
	emoji: {
		fontSize: 64,
		marginBottom: 14,
	},
	title: {
		fontSize: 28,
		fontWeight: '900',
		color: '#073B4C',
		textAlign: 'center',
	},
	desc: {
		marginTop: 14,
		marginBottom: 28,
		fontSize: 15,
		lineHeight: 24,
		color: '#4F7180',
		textAlign: 'center',
		fontWeight: '600',
	},
	primaryButton: {
		width: '100%',
		height: 56,
		borderRadius: 20,
		backgroundColor: '#00A8E8',
		justifyContent: 'center',
		alignItems: 'center',
	},
	primaryText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '900',
	},
	textButton: {
		marginTop: 16,
	},
	textButtonText: {
		color: '#008AC0',
		fontSize: 14,
		fontWeight: '800',
	},
});
