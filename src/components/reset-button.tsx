import { Alert } from '@/lib/alert';
import { api, messageOf, type Role } from '@/lib/api';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

type Counts = {
	/** 신청 과정, 과제, 수업 일정 */
	courses: number;
	tasks: number;
	schedules: number;
	/** 나 말고 이 기록에 들어 있는 학생 */
	others: number;
};

const LABEL = { student: '학생 기록', teacher: '선생님 기록' };

const total = ({ courses, tasks, schedules }: Counts) =>
	courses + tasks + schedules;

/** 관리자 전용: 시험하느라 쌓인 내 학생 기록이나 선생님 기록을 지운다. */
export function ResetButton() {
	const [busy, setBusy] = useState(false);

	const run = async (job: () => Promise<void>) => {
		if (busy) return;
		setBusy(true);
		try {
			await job();
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setBusy(false);
		}
	};

	const reset = (as: Role) =>
		void run(async () => {
			await api('/admin/reset', { body: { as } });
			Alert.alert('초기화했어요', `${LABEL[as]}을 모두 지웠어요.`, [
				{
					text: '확인',
					onPress: () => {
						// 홈에 남아 있는 숫자와 목록을 새로 받는다.
						if (Platform.OS === 'web') window.location.reload();
						else router.replace('/');
					},
				},
			]);
		});

	const confirm = (as: Role, counts: Counts) => {
		if (!total(counts)) {
			Alert.alert(`지울 ${LABEL[as]}이 없어요`);
			return;
		}

		Alert.alert(
			`${LABEL[as]}을 지울까요?`,
			[
				`신청 과정 ${counts.courses}건, 과제 ${counts.tasks}건, 수업 일정 ${counts.schedules}건을 지워요. 되돌릴 수 없어요.`,
				counts.others
					? `⚠️ 다른 학생 ${counts.others}명의 기록도 들어 있어요. 그 학생들은 연결이 끊기고 과제 진행과 수업 일정이 사라져요.`
					: '',
			]
				.filter(Boolean)
				.join('\n\n'),
			[
				{ text: '취소', style: 'cancel' },
				{ text: '지우기', style: 'destructive', onPress: () => reset(as) },
			],
		);
	};

	const choose = () =>
		void run(async () => {
			const counts = await api<Record<Role, Counts>>('/admin/reset');
			Alert.alert(
				'어떤 기록을 지울까요?',
				'내 계정의 기록만 지워요. 내 정보, 자격증, 활동 풀장, 단체 앱, 직접 등록한 일정과 안내는 남아요.',
				[
					{ text: '취소', style: 'cancel' },
					...(['student', 'teacher'] as const).map((as) => ({
						text: `${LABEL[as]} ${total(counts[as])}건`,
						onPress: () => confirm(as, counts[as]),
					})),
				],
			);
		});

	return (
		<Pressable
			role="button"
			style={styles.button}
			disabled={busy}
			onPress={choose}>
			<Text style={styles.text}>{busy ? '처리 중...' : '내 데이터 초기화'}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	button: {
		height: 44,
		marginTop: 8,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: '#FFE7E7',
	},
	text: { fontSize: 14, fontWeight: '700', color: '#D94343' },
});
