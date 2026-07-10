import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
	ActivityIndicator,
	Alert,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

import { supabase } from '@/lib/supabase';

type Role = 'teacher' | 'student';

export default function LoginScreen() {
	const { role } = useLocalSearchParams<{ role?: Role }>();
	const validRole: Role = role === 'teacher' ? 'teacher' : 'student';

	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [isLoading, setIsLoading] = useState(false);

	const handleLogin = async () => {
		if (!email || !password) {
			Alert.alert('입력 확인', '이메일과 비밀번호를 입력해주세요.');
			return;
		}

		setIsLoading(true);

		const { data, error } = await supabase.auth.signInWithPassword({
			email: email.trim(),
			password,
		});

		if (error) {
			setIsLoading(false);

			if (
				error.message.toLowerCase().includes('email not confirmed') ||
				error.message.toLowerCase().includes('not confirmed')
			) {
				Alert.alert(
					'이메일 인증 필요',
					'가입할 때 입력한 이메일에서 인증을 완료한 뒤 다시 로그인해주세요.',
				);
				return;
			}

			Alert.alert('로그인 실패', error.message);
			return;
		}

		const user = data.user;

		if (!user) {
			setIsLoading(false);
			Alert.alert('로그인 실패', '사용자 정보를 찾을 수 없어요.');
			return;
		}

		if (!user.email_confirmed_at) {
			setIsLoading(false);
			Alert.alert(
				'이메일 인증 필요',
				'이메일 인증을 완료한 뒤 다시 로그인해주세요.',
			);
			return;
		}

		const { data: profile, error: profileError } = await supabase
			.from('profiles')
			.select('role')
			.eq('id', user.id)
			.single();

		setIsLoading(false);

		if (profileError || !profile) {
			Alert.alert('프로필 없음', '사용자 역할 정보를 찾을 수 없어요.');
			return;
		}

		router.replace(profile.role === 'teacher' ? '/teacher' : '/student');
	};

	return (
		<View style={styles.container}>
			<Text style={styles.emoji}>{validRole === 'teacher' ? '🧑‍🏫' : '🤿'}</Text>
			<Text style={styles.title}>로그인</Text>
			<Text style={styles.subtitle}>
				이메일 인증을 완료한 뒤 로그인해주세요
			</Text>

			<View style={styles.formCard}>
				<Text style={styles.label}>이메일</Text>
				<TextInput
					style={styles.input}
					placeholder="email@example.com"
					placeholderTextColor="#9AB0BA"
					keyboardType="email-address"
					autoCapitalize="none"
					autoCorrect={false}
					value={email}
					onChangeText={setEmail}
				/>

				<Text style={styles.label}>비밀번호</Text>
				<TextInput
					style={styles.input}
					placeholder="비밀번호 입력"
					placeholderTextColor="#9AB0BA"
					secureTextEntry
					value={password}
					onChangeText={setPassword}
				/>

				<Pressable
					style={[styles.loginButton, isLoading && styles.disabledButton]}
					onPress={handleLogin}
					disabled={isLoading}>
					{isLoading ? (
						<ActivityIndicator color="#FFFFFF" />
					) : (
						<Text style={styles.loginButtonText}>로그인하기</Text>
					)}
				</Pressable>

				<Pressable
					onPress={() =>
						router.replace({
							pathname: '/auth/signup',
							params: { role: validRole },
						})
					}>
					<Text style={styles.switchText}>처음이라면 회원가입하기</Text>
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		paddingHorizontal: 24,
		justifyContent: 'center',
		backgroundColor: '#EAF8FF',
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
	disabledButton: {
		opacity: 0.65,
	},
	loginButtonText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '900',
	},
	switchText: {
		marginTop: 18,
		textAlign: 'center',
		color: '#008AC0',
		fontSize: 14,
		fontWeight: '800',
	},
});
