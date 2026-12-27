import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, messageOf, type Role } from '@/lib/api';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

/** 관리자 전용: 선생님 화면과 학생 화면을 오간다. role은 지금 보고 있는 화면. */
export function RoleSwitch({ role }: { role: Role }) {
	const [busy, setBusy] = useState(false);
	const next: Role = role === 'teacher' ? 'student' : 'teacher';

	const change = async () => {
		setBusy(true);

		try {
			await api('/admin/role', { body: { role: next } });
			router.replace(next === 'teacher' ? '/teacher' : '/student');
		} catch (error) {
			Alert.alert('바꾸지 못했어요', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	return (
		<Pressable
			role="button"
			style={styles.button}
			disabled={busy}
			onPress={() => void change()}>
			<Text style={styles.text}>
				{busy
					? '여는 중...'
					: next === 'teacher'
						? '👩‍🏫 선생님 화면으로 가기'
						: '🤿 학생 화면으로 가기'}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	button: {
		height: 44,
		marginBottom: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	text: {
		fontSize: 14,
		fontWeight: '700',
		color: P.ink,
	},
});
