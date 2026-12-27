import { Alert } from '@/lib/alert';
import { messageOf, signInWithKakao, type Role } from '@/lib/api';
import { getTrial } from '@/lib/trial';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

export function KakaoButton({ role }: { role: Role }) {
	const [busy, setBusy] = useState(false);

	const start = async () => {
		if (getTrial()) {
			router.push({ pathname: '/auth/welcome', params: { role } });
			return;
		}

		setBusy(true);

		try {
			await signInWithKakao(role);
			// 카카오로 떠나는 중. 뒤로 돌아왔을 때 다시 누를 수 있게 잠시 뒤 풀어 준다.
			setTimeout(() => setBusy(false), 5000);
		} catch (error) {
			setBusy(false);
			Alert.alert('로그인 실패', messageOf(error));
		}
	};

	return (
		<Pressable
			role="button"
			style={styles.button}
			disabled={busy}
			onPress={() => void start()}>
			{busy ? (
				<ActivityIndicator color="#191919" />
			) : (
				<Text style={styles.text}>💬 카카오로 시작하기</Text>
			)}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	button: {
		height: 56,
		marginBottom: 16,
		borderRadius: 14,
		backgroundColor: '#FEE500',
		alignItems: 'center',
		justifyContent: 'center',
	},
	text: {
		fontSize: 17,
		fontWeight: '700',
		color: '#191919',
	},
});
