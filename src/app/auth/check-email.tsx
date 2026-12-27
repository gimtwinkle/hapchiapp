import { OceanShell } from '@/components/ocean';
import { P } from '@/constants/palette';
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
		<OceanShell
			title="인증 메일을 보냈어요"
			subtitle="메일함에서 인증 버튼을 누른 뒤 로그인해주세요.">
			<View style={styles.card}>
				{hydrated && email ? <Text style={styles.desc}>{email}</Text> : null}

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
		</OceanShell>
	);
}

const styles = StyleSheet.create({
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 28,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: P.line,
	},
	desc: {
		marginBottom: 20,
		fontSize: 15,
		lineHeight: 24,
		color: P.muted,
		textAlign: 'center',
		fontWeight: '400',
	},
	primaryButton: {
		width: '100%',
		height: 56,
		borderRadius: 14,
		backgroundColor: P.teal,
		justifyContent: 'center',
		alignItems: 'center',
	},
	primaryText: {
		color: '#FFFFFF',
		fontSize: 17,
		fontWeight: '700',
	},
	textButton: {
		marginTop: 16,
	},
	textButtonText: {
		color: P.teal,
		fontSize: 14,
		fontWeight: '600',
	},
});
