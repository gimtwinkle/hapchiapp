import { PhotoViewer } from '@/components/photo-viewer';
import { P } from '@/constants/palette';
import { WebPushCard } from '@/components/web-push-card';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { goBack } from '@/lib/navigation';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type Applicant = {
	id: string;
	/** 강사로 가입, 학생에서 강사로, 강사에서 학생으로, 강사의 협회 추가 */
	kind: 'signup' | 'to_teacher' | 'to_student' | 'add_agency';
	/** 연결된 학생 수 */
	students: number;
	name: string | null;
	email: string | null;
	/** 이미 승인받은 협회 (협회 추가), 또는 신청한 협회 */
	instructor_agency: string | null;
	/** 확인할 자격. photo: 사진이 있는지 */
	credentials: { agency: string; no: string; photo: 0 | 1 }[];
	created_at: string;
};

const KINDS = {
	signup: '강사 가입',
	to_teacher: '학생 → 강사',
	to_student: '강사 → 학생',
	add_agency: '협회 추가',
};

const photoUrl = (id: string, agency: string) =>
	`/api/admin/requests/${id}/photos/${encodeURIComponent(agency)}`;

/** 관리자 전용: 강사 가입과 역할 변경을 승인하거나 거절한다. */
export default function AdminScreen() {
	const [applicants, setApplicants] = useState<Applicant[] | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [photo, setPhoto] = useState<{ title: string; uri: string } | null>(null);
	const [processingId, setProcessingId] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			setApplicants(await api<Applicant[]>('/admin/requests'));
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
			await api(`/admin/requests/${applicant.id}`, {
				body: { approve, kind: applicant.kind },
			});
			Alert.alert(
				approve ? '승인 완료' : '거절 완료',
				`${applicant.name ?? '이름 없음'}님의 ${KINDS[applicant.kind]} 요청을 ${approve ? '승인' : '거절'}했어요.`,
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
			`${KINDS[applicant.kind]} 요청을 ${label}할까요?`,
			applicant.kind === 'to_student'
				? `${applicant.name ?? '이름 없음'} · 연결된 학생 ${applicant.students}명은 선생님이 없는 상태가 돼요.`
				: `${applicant.name ?? '이름 없음'} · ${applicant.credentials.map(({ agency, no }) => `${agency} ${no}`).join(' · ')}\n처리하면 자격증 사진은 삭제돼요.`,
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

			<Text style={styles.title}>관리자 승인</Text>
			<Text style={styles.desc}>
				강사 가입, 역할 변경, 협회 추가를 승인해요. 자격증 사진을 누르면 크게 볼 수 있고, 처리하면 삭제돼요.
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
				<ActivityIndicator color={P.teal} />
			) : (
				<>
					<WebPushCard />

					{applicants.length === 0 ? (
						<View style={styles.card}>
							<Text style={styles.info}>승인을 기다리는 요청이 없어요.</Text>
						</View>
					) : null}

					{applicants.map((applicant) => (
						<View key={applicant.id} style={styles.card}>
							<Text style={styles.kind}>{KINDS[applicant.kind]}</Text>
							<Text style={styles.name}>
								{applicant.name ?? '이름 없음'}
							</Text>
							{applicant.kind === 'to_student' ? (
								<Text style={styles.info}>
									연결된 학생 {applicant.students}명
								</Text>
							) : (
								<>
									{applicant.kind === 'add_agency' ? (
										<Text style={styles.info}>
											지금 협회 {applicant.instructor_agency ?? '-'}
										</Text>
									) : null}
									{applicant.credentials.map(({ agency, no, photo: has }) => {
										const uri = photoUrl(applicant.id, agency);
										const title = `${applicant.name ?? '이름 없음'} · ${agency} ${no}`;
										return (
											<View key={agency} style={styles.credential}>
												<Text style={styles.credentialText}>
													{agency} {no}
												</Text>
												{has ? (
													<Pressable
														role="button"
														aria-label={`${agency} 자격증 크게 보기`}
														onPress={() => setPhoto({ title, uri })}>
														<Image
															source={{ uri }}
															style={styles.photo}
															resizeMode="contain"
															alt={title}
														/>
													</Pressable>
												) : (
													<Text style={styles.info}>자격증 사진이 없어요.</Text>
												)}
											</View>
										);
									})}
								</>
							)}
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

			{photo ? (
				<PhotoViewer
					{...photo}
					onClose={() => setPhoto(null)}
					onError={() => {
						setPhoto(null);
						Alert.alert('사진을 불러오지 못했어요', '이미 처리한 요청일 수 있어요.');
					}}
				/>
			) : null}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: P.mist,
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
		borderRadius: 12,
		marginBottom: 18,
		borderWidth: 1,
		borderColor: P.line,
	},
	backText: {
		color: P.ink,
		fontWeight: '600',
	},
	title: {
		fontSize: 30,
		fontWeight: '700',
		color: P.ink,
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		lineHeight: 22,
		color: P.muted,
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 14,
		padding: 18,
		marginBottom: 12,
		borderWidth: 1,
		borderColor: P.line,
	},
	kind: {
		alignSelf: 'flex-start',
		paddingHorizontal: 10,
		paddingVertical: 5,
		marginBottom: 10,
		borderRadius: 999,
		overflow: 'hidden',
		backgroundColor: P.tint,
		fontSize: 12,
		fontWeight: '600',
		color: P.teal,
	},
	name: {
		fontSize: 19,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 10,
	},
	credential: {
		padding: 12,
		marginBottom: 10,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
	},
	credentialText: {
		fontSize: 15,
		fontWeight: '700',
		color: P.ink,
	},
	photo: {
		width: '100%',
		height: 160,
		marginTop: 10,
		borderRadius: 10,
		backgroundColor: P.mist,
	},
	info: {
		fontSize: 14,
		color: P.muted,
		fontWeight: '500',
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
		borderRadius: 12,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	reject: {
		backgroundColor: '#FFE7E7',
	},
	approveText: {
		color: '#FFFFFF',
		fontWeight: '700',
	},
	rejectText: {
		color: '#D94343',
		fontWeight: '700',
	},
});
