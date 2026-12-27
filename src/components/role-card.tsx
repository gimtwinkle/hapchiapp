import { CredentialFields } from '@/components/credential-fields';
import { RoleSwitch } from '@/components/role-switch';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, getMe, messageOf, type Me } from '@/lib/api';
import { missingCredential, type Credential } from '@/lib/credentials';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/** 개인정보 수정: 역할 변경을 신청한다. 관리자가 승인하면 바뀐다. */
export function RoleCard() {
	const [me, setMe] = useState<Me | null>(null);
	const [writing, setWriting] = useState(false);
	const [credentials, setCredentials] = useState<Credential[]>([]);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		getMe()
			.then(setMe)
			.catch(() => {});
	}, []);

	// 승인 전의 강사는 auth/pending에서 신청을 취소할 수 있다.
	if (!me || (!me.is_admin && me.role === 'teacher' && me.teacher_status !== 'approved')) {
		return null;
	}

	if (me.is_admin) {
		return (
			<View style={styles.card}>
				<Text style={styles.title}>🔄 선생님과 학생 모두 쓰기</Text>
				<Text style={styles.text}>
					관리자는 선생님이면서 학생이에요. 학생 화면에서 내 이름을 검색해
					요청을 보내고, 선생님 화면에서 바로 승인해 볼 수 있어요.
				</Text>
				<View style={styles.switches}>
					<RoleSwitch role="student" />
					<RoleSwitch role="teacher" />
				</View>
			</View>
		);
	}

	const student = me.role === 'student';

	const run = async (job: () => Promise<unknown>) => {
		if (busy) return;
		setBusy(true);

		try {
			await job();
			setWriting(false);
			setMe(await getMe());
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const apply = () => {
		const missing = missingCredential(credentials);
		if (missing) {
			Alert.alert('입력 확인', missing);
			return;
		}

		void run(() =>
			api('/role-request', {
				body: { role: 'teacher', credentials },
			}),
		);
	};

	const askStudent = () =>
		Alert.alert(
			'학생으로 바꿀까요?',
			'관리자가 승인하면 강사 기능을 쓸 수 없고, 연결된 학생들은 선생님이 없는 상태가 돼요.',
			[
				{ text: '취소', style: 'cancel' },
				{
					text: '신청하기',
					onPress: () =>
						void run(() => api('/role-request', { body: { role: 'student' } })),
				},
			],
		);

	return (
		<View style={styles.card}>
			<Text style={styles.title}>🔄 역할 변경</Text>
			<Text style={styles.text}>
				{me.role_request
					? `${me.role_request === 'teacher' ? '강사로' : '학생으로'} 바꾸는 요청을 관리자가 확인하고 있어요.`
					: `지금은 ${student ? '학생이에요' : '강사예요'}. 관리자가 승인하면 바뀌어요.`}
			</Text>

			{writing && !me.role_request ? (
				<View style={styles.form}>
					<CredentialFields value={credentials} onChange={setCredentials} />
				</View>
			) : null}

			<Pressable
				role="button"
				style={[styles.button, writing && styles.strong]}
				disabled={busy}
				onPress={
					me.role_request
						? () => void run(() => api('/role-request', { method: 'DELETE' }))
						: !student
							? askStudent
							: writing
								? apply
								: () => setWriting(true)
				}>
				<Text style={[styles.buttonText, writing && styles.strongText]}>
					{busy
						? '처리 중...'
						: me.role_request
							? '요청 취소'
							: writing
								? '승인 요청하기'
								: student
									? '강사로 바꾸기'
									: '학생으로 바꾸기'}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	switches: {
		marginTop: 14,
	},
	card: {
		padding: 18,
		marginBottom: 12,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	title: {
		fontSize: 16,
		fontWeight: '600',
		color: P.ink,
	},
	text: {
		marginTop: 6,
		fontSize: 14,
		lineHeight: 21,
		color: P.muted,
	},
	form: {
		marginTop: 14,
	},
	button: {
		height: 44,
		marginTop: 12,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	strong: {
		backgroundColor: P.teal,
	},
	buttonText: {
		fontSize: 14,
		fontWeight: '700',
		color: P.ink,
	},
	strongText: {
		color: '#FFFFFF',
	},
});
