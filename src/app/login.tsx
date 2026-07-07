import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export default function LoginScreen() {
	return (
		<View style={styles.container}>
			<View style={styles.bgCircleOne} />
			<View style={styles.bgCircleTwo} />

			<Text style={styles.emoji}>🌊</Text>
			<Text style={styles.title}>로그인</Text>
			<Text style={styles.subtitle}>DTOD Dive에 오신 걸 환영해요</Text>

			<View style={styles.formCard}>
				<Text style={styles.label}>이메일</Text>
				<TextInput
					style={styles.input}
					placeholder="email@example.com"
					placeholderTextColor="#9AB0BA"
					keyboardType="email-address"
					autoCapitalize="none"
				/>

				<Text style={styles.label}>비밀번호</Text>
				<TextInput
					style={styles.input}
					placeholder="비밀번호 입력"
					placeholderTextColor="#9AB0BA"
					secureTextEntry
				/>

				<Link href="/student" asChild>
					<Pressable style={styles.loginButton}>
						<Text style={styles.loginButtonText}>로그인하기</Text>
					</Pressable>
				</Link>

				<Pressable style={styles.kakaoButton}>
					<Text style={styles.kakaoButtonText}>카카오로 시작하기</Text>
				</Pressable>
			</View>

			<Text style={styles.helpText}>
				학생/선생님 계정으로 수행과제를 관리해요
			</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		paddingHorizontal: 24,
		justifyContent: 'center',
		backgroundColor: '#EAF8FF',
		overflow: 'hidden',
	},
	bgCircleOne: {
		position: 'absolute',
		width: 260,
		height: 260,
		borderRadius: 130,
		backgroundColor: '#B7ECFF',
		top: -80,
		right: -80,
		opacity: 0.9,
	},
	bgCircleTwo: {
		position: 'absolute',
		width: 220,
		height: 220,
		borderRadius: 110,
		backgroundColor: '#BDEED8',
		bottom: -70,
		left: -80,
		opacity: 0.8,
	},
	emoji: {
		fontSize: 54,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 36,
		fontWeight: '900',
		color: '#073B4C',
		textAlign: 'center',
	},
	subtitle: {
		marginTop: 8,
		marginBottom: 28,
		fontSize: 15,
		color: '#4F7180',
		textAlign: 'center',
		fontWeight: '600',
	},
	formCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 32,
		padding: 24,
		shadowColor: '#0A3D62',
		shadowOpacity: 0.12,
		shadowRadius: 24,
		shadowOffset: { width: 0, height: 12 },
		elevation: 8,
	},
	label: {
		marginBottom: 8,
		fontSize: 13,
		color: '#376274',
		fontWeight: '800',
	},
	input: {
		height: 54,
		borderRadius: 18,
		backgroundColor: '#F3FBFF',
		paddingHorizontal: 16,
		marginBottom: 16,
		fontSize: 15,
		color: '#12384A',
		borderWidth: 1,
		borderColor: '#D7EEF7',
	},
	loginButton: {
		height: 56,
		borderRadius: 20,
		backgroundColor: '#00A8E8',
		justifyContent: 'center',
		alignItems: 'center',
		marginTop: 8,
	},
	loginButtonText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '900',
	},
	kakaoButton: {
		height: 56,
		borderRadius: 20,
		backgroundColor: '#FEE500',
		justifyContent: 'center',
		alignItems: 'center',
		marginTop: 12,
	},
	kakaoButtonText: {
		color: '#3C1E1E',
		fontSize: 16,
		fontWeight: '900',
	},
	helpText: {
		marginTop: 22,
		textAlign: 'center',
		color: '#6B8792',
		fontSize: 13,
		fontWeight: '600',
	},
});
