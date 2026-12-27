import { WebPushCard } from '@/components/web-push-card';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type Applicant = {
	id: string;
	name: string | null;
	email: string | null;
	instructor_agency: string | null;
	instructor_no: string | null;
	created_at: string;
};

/** 관리자 전용: 강사로 가입한 사람을 승인하거나 거절한다. */
export default function AdminScreen() {
	const [applicants, setApplicants] = useState<Applicant[] | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [processingId, setProcessingId] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			setApplicants(await api<Applicant[]>('/admin/teachers'));
			setLoadError(null);
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			setLoadError(messageOf(error));
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	const answer = async (applicant: Applicant, approve: boolean) => {
		if (processingId) return;

		setProcessingId(applicant.id);

		try {
			await api(`/admin/teachers/${applicant.id}`, { body: { approve } });
			Alert.alert(
				approve ? '승인 완료' : '거절 완료',
				`${applicant.name ?? '이름 없음'}님의 강사 신청을 ${approve ? '승인' : '거절'}했어요.`,
			);
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setProcessingId(null);
		}

		await load();
	};

	const confirm = (applicant: Applicant, approve: boolean) => {
		const label = approve ? '승인' : '거절';

		Alert.alert(
			`강사 신청을 ${label}할까요?`,
			`${applicant.name ?? '이름 없음'} · ${applicant.instructor_agency ?? '-'} · ${applicant.instructor_no ?? '-'}`,
			[
				{ text: '취소', style: 'cancel' },
				{
					text: label,
					style: approve ? 'default' : 'destructive',
					onPress: () => void answer(applicant, approve),
				},
			],
		);
	};

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<Pressable
				role="button"
				style={styles.backButton}
				onPress={() => goBack('/')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.title}>강사 승인</Text>
			<Text style={styles.desc}>
				승인한 강사만 학생에게 보이고 수업을 관리할 수 있어요.
			</Text>

			{loadError ? (
				<View style={styles.card}>
					<Text style={styles.info}>{loadError}</Text>
					<Pressable
						role="button"
						style={styles.button}
						onPress={() => void load()}>
						<Text style={styles.approveText}>다시 불러오기</Text>
					</Pressable>
				</View>
			) : !applicants ? (
				<ActivityIndicator color="#34B6D8" />
			) : (
				<>
					<WebPushCard />

					{applicants.length === 0 ? (
						<View style={styles.card}>
							<Text style={styles.info}>승인을 기다리는 강사가 없어요.</Text>
						</View>
					) : null}

					{applicants.map((applicant) => (
						<View key={applicant.id} style={styles.card}>
							<Text style={styles.name}>
								🧑‍🏫 {applicant.name ?? '이름 없음'}
							</Text>
							<Text style={styles.info}>
								협회 {applicant.instructor_agency ?? '-'}
							</Text>
							<Text style={styles.info}>
								강사번호 {applicant.instructor_no ?? '-'}
							</Text>
							{applicant.email ? (
								<Text style={styles.info}>📧 {applicant.email}</Text>
							) : null}
							<Text style={styles.info}>
								가입일 {new Date(applicant.created_at).toLocaleDateString('ko-KR')}
							</Text>

							<View style={styles.row}>
								<Pressable
									role="button"
									style={[styles.button, styles.reject]}
									disabled={processingId !== null}
									onPress={() => confirm(applicant, false)}>
									<Text style={styles.rejectText}>거절</Text>
								</Pressable>
								<Pressable
									role="button"
									style={styles.button}
									disabled={processingId !== null}
									onPress={() => confirm(applicant, true)}>
									<Text style={styles.approveText}>
										{processingId === applicant.id ? '처리 중...' : '승인'}
									</Text>
								</Pressable>
							</View>
						</View>
					))}
				</>
			)}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: '#EAF9FF',
	},
	content: {
		padding: 24,
		paddingTop: 64,
	},
	backButton: {
		alignSelf: 'flex-start',
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 14,
		marginBottom: 18,
	},
	backText: {
		color: '#31515C',
		fontWeight: '800',
	},
	title: {
		fontSize: 30,
		fontWeight: '900',
		color: '#1F4E5F',
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		lineHeight: 22,
		color: '#5C7C89',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 18,
		padding: 18,
		marginBottom: 12,
	},
	name: {
		fontSize: 19,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 10,
	},
	info: {
		fontSize: 14,
		color: '#526F7A',
		fontWeight: '700',
		marginBottom: 5,
	},
	row: {
		flexDirection: 'row',
		gap: 8,
	},
	button: {
		flexGrow: 1,
		flexBasis: 0,
		minHeight: 46,
		marginTop: 12,
		borderRadius: 14,
		backgroundColor: '#34B6D8',
		alignItems: 'center',
		justifyContent: 'center',
	},
	reject: {
		backgroundColor: '#FFE7E7',
	},
	approveText: {
		color: '#FFFFFF',
		fontWeight: '900',
	},
	rejectText: {
		color: '#D94343',
		fontWeight: '900',
	},
});
