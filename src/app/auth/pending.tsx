import { AdminCard } from '@/components/admin-card';
import { WebPushCard } from '@/components/web-push-card';
import { Alert } from '@/lib/alert';
import { api, getMe, hasNoProfile, homeOf, messageOf, type Me } from '@/lib/api';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

/** 강사로 가입했지만 관리자가 아직 승인하지 않았거나 거절한 사람의 첫 화면 */
export default function PendingScreen() {
	const [me, setMe] = useState<Me | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [agency, setAgency] = useState('');
	const [instructorNo, setInstructorNo] = useState('');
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
			setAgency(latest.instructor_agency ?? '');
			setInstructorNo(latest.instructor_no ?? '');
			setLoadError(null);
		} catch (error) {
			if (hasNoProfile(error)) router.replace('/auth/welcome');
			else setLoadError(messageOf(error));
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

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
		if (!agency.trim() || !instructorNo.trim()) {
			Alert.alert('입력 확인', '협회와 강사번호를 입력해 주세요.');
			return;
		}

		void run(() =>
			api('/teacher-application', {
				body: { instructorAgency: agency, instructorNo },
			}),
		);
	};

	const becomeStudent = () =>
		Alert.alert(
			'학생으로 바꿀까요?',
			'강사 신청은 취소되고, 다시 강사로 바꿀 수 없어요.',
			[
				{ text: '취소', style: 'cancel' },
				{
					text: '학생으로 바꾸기',
					onPress: () =>
						void run(() => api('/teacher-application', { method: 'DELETE' })),
				},
			],
		);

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
				<ActivityIndicator color="#00A8E8" />
			</View>
		);
	}

	const rejected = me.teacher_status === 'rejected';

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Text style={styles.emoji}>{rejected ? '📝' : '⏳'}</Text>
			<Text style={styles.title}>
				{rejected ? '강사 정보를 확인해 주세요' : '승인을 기다리고 있어요'}
			</Text>
			<Text style={styles.desc}>
				{rejected
					? '이번 신청은 승인되지 않았어요. 정보를 고쳐서 다시 신청할 수 있어요.'
					: '관리자가 강사 정보를 확인하고 있어요. 승인되면 바로 시작할 수 있어요.'}
			</Text>

			<AdminCard />
			<WebPushCard />

			<View style={styles.card}>
				{rejected ? (
					<>
						<Text style={styles.label}>협회</Text>
						<TextInput
							aria-label="협회"
							style={styles.input}
							maxLength={40}
							value={agency}
							onChangeText={setAgency}
						/>
						<Text style={styles.label}>강사번호</Text>
						<TextInput
							aria-label="강사번호"
							style={styles.input}
							autoCapitalize="characters"
							maxLength={80}
							value={instructorNo}
							onChangeText={setInstructorNo}
						/>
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
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		padding: 24,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#EAF8FF',
	},
	container: {
		flex: 1,
		backgroundColor: '#EAF8FF',
	},
	content: {
		flexGrow: 1,
		padding: 24,
		justifyContent: 'center',
	},
	emoji: {
		fontSize: 54,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 26,
		fontWeight: '900',
		color: '#073B4C',
		textAlign: 'center',
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		lineHeight: 22,
		color: '#4F7180',
		textAlign: 'center',
		fontWeight: '600',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 18,
		padding: 18,
		marginBottom: 12,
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
		fontSize: 16,
		color: '#12384A',
		borderWidth: 1,
		borderColor: '#D7EEF7',
	},
	info: {
		fontSize: 15,
		color: '#31515C',
		fontWeight: '700',
		marginBottom: 6,
	},
	button: {
		height: 52,
		marginTop: 8,
		borderRadius: 18,
		backgroundColor: '#00A8E8',
		alignItems: 'center',
		justifyContent: 'center',
	},
	disabled: {
		opacity: 0.65,
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 16,
		fontWeight: '900',
	},
	link: {
		marginTop: 16,
		textAlign: 'center',
		color: '#5F7F8C',
		fontSize: 14,
		fontWeight: '700',
	},
});
