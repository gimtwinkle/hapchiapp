import { OceanShell } from '@/components/ocean';
import { P } from '@/constants/palette';
import { CredentialFields } from '@/components/credential-fields';
import { AdminCard } from '@/components/admin-card';
import { PushPrompt } from '@/components/push-prompt';
import { WebPushCard } from '@/components/web-push-card';
import { Alert } from '@/lib/alert';
import { api, getMe, hasNoProfile, homeOf, messageOf, type Me } from '@/lib/api';
import {
	missingCredential,
	splitCredentials,
	type Credential,
} from '@/lib/credentials';
import { useTrial } from '@/lib/trial';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

/** 강사로 가입했지만 관리자가 아직 승인하지 않았거나 거절한 사람의 첫 화면 */
export default function PendingScreen() {
	const trial = useTrial();
	const [me, setMe] = useState<Me | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [credentials, setCredentials] = useState<Credential[]>([]);
	const [busy, setBusy] = useState(false);

	const load = useCallback(async () => {
		try {
			const latest = await getMe();
			const home = homeOf(latest);

			if (home !== '/auth/pending') {
				router.replace(home);
				return;
			}

			setMe(latest);
			setCredentials(
				splitCredentials(latest.instructor_agency, latest.instructor_no),
			);
			setLoadError(null);
		} catch (error) {
			if (hasNoProfile(error)) router.replace('/auth/welcome');
			else setLoadError(messageOf(error));
		}
	}, []);

	const trying = !!trial;
	useEffect(() => {
		if (!trying) void load();
	}, [load, trying]);

	const run = async (job: () => Promise<unknown>) => {
		if (busy) return;
		setBusy(true);

		try {
			await job();
			await load();
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const reapply = () => {
		const missing = missingCredential(credentials);
		if (missing) {
			Alert.alert('입력 확인', missing);
			return;
		}

		void run(() =>
			api('/teacher-application', {
				body: { credentials },
			}),
		);
	};

	const becomeStudent = () =>
		Alert.alert(
			'학생으로 바꿀까요?',
			'강사 신청은 취소돼요. 나중에 설정에서 역할 변경을 신청할 수 있어요.',
			[
				{ text: '취소', style: 'cancel' },
				{
					text: '학생으로 바꾸기',
					onPress: () =>
						void run(() => api('/teacher-application', { method: 'DELETE' })),
				},
			],
		);

	if (trial) {
		return (
			<OceanShell
				title="승인을 기다리고 있어요"
				subtitle="관리자가 강사 정보를 확인하고 있어요. 승인되면 바로 시작할 수 있어요.">
				<View style={styles.card}>
					<Text style={styles.info}>이름 {trial.applicant?.name ?? '-'}</Text>
					<Text style={styles.info}>협회 {trial.applicant?.agency ?? '-'}</Text>
					<Text style={styles.info}>
						강사번호 {trial.applicant?.instructorNo ?? '-'}
					</Text>
					<Pressable
						role="button"
						style={styles.button}
						onPress={() => router.replace('/teacher')}>
						<Text style={styles.buttonText}>승인된 다음 화면 보기</Text>
					</Pressable>
				</View>
				<Pressable role="button" onPress={() => router.replace('/student')}>
					<Text style={styles.link}>강사가 아니에요. 학생으로 바꾸기</Text>
				</Pressable>
			</OceanShell>
		);
	}

	if (loadError) {
		return (
			<View style={styles.center}>
				<Text style={styles.desc}>{loadError}</Text>
				<Pressable role="button" onPress={() => router.replace('/')}>
					<Text style={styles.link}>처음으로</Text>
				</Pressable>
			</View>
		);
	}

	if (!me) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color={P.teal} />
			</View>
		);
	}

	const rejected = me.teacher_status === 'rejected';

	return (
		<OceanShell title={rejected ? '강사 정보를 확인해 주세요' : '승인을 기다리고 있어요'} subtitle={
				rejected
					? '이번 신청은 승인되지 않았어요. 정보를 고치고 자격증 사진을 다시 올려 신청할 수 있어요.'
					: '관리자가 강사 정보를 확인하고 있어요. 승인되면 바로 시작할 수 있어요.'
			}>
			<AdminCard />
			<PushPrompt role="teacher" />
			<WebPushCard />

			<View style={styles.card}>
				{rejected ? (
					<>
						<CredentialFields value={credentials} onChange={setCredentials} />
					</>
				) : (
					<>
						<Text style={styles.info}>이름 {me.name ?? '-'}</Text>
						<Text style={styles.info}>협회 {me.instructor_agency ?? '-'}</Text>
						<Text style={styles.info}>강사번호 {me.instructor_no ?? '-'}</Text>
					</>
				)}

				<Pressable
					role="button"
					style={[styles.button, busy && styles.disabled]}
					disabled={busy}
					onPress={rejected ? reapply : () => void run(async () => {})}>
					<Text style={styles.buttonText}>
						{busy ? '확인 중...' : rejected ? '다시 신청하기' : '승인됐는지 확인하기'}
					</Text>
				</Pressable>
			</View>

			<Pressable role="button" onPress={becomeStudent}>
				<Text style={styles.link}>강사가 아니에요. 학생으로 바꾸기</Text>
			</Pressable>
			<Pressable role="button" onPress={() => router.push('/settings')}>
				<Text style={styles.link}>설정과 로그아웃</Text>
			</Pressable>
		</OceanShell>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		padding: 24,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		lineHeight: 22,
		color: P.muted,
		textAlign: 'center',
		fontWeight: '400',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 14,
		padding: 18,
		marginBottom: 12,
		borderWidth: 1,
		borderColor: P.line,
	},
	info: {
		fontSize: 15,
		color: P.ink,
		fontWeight: '500',
		marginBottom: 6,
	},
	button: {
		height: 52,
		marginTop: 8,
		borderRadius: 14,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabled: {
		opacity: 0.65,
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 16,
		fontWeight: '700',
	},
	link: {
		marginTop: 16,
		textAlign: 'center',
		color: P.muted,
		fontSize: 14,
		fontWeight: '500',
	},
});
