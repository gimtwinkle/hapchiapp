import { P } from '@/constants/palette';
import { goBack } from '@/lib/navigation';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	FlatList,
	Pressable,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type StudentItem = {
	id: string;
	name: string | null;
	phone: string | null;
	email: string | null;
	foot_size: string | null;
	level: string | null;
	memo: string | null;
};

type StudentRequest = {
	id: string;
	name: string | null;
	phone: string | null;
	level: string | null;
	memo: string | null;
	course_name: string;
};

export default function TeacherStudentsPage() {
	const [loading, setLoading] = useState(true);
	const [students, setStudents] = useState<StudentItem[]>([]);

	const [requests, setRequests] = useState<StudentRequest[]>([]);
	const [processingId, setProcessingId] = useState<string | null>(null);

	useEffect(() => {
		loadStudents();
	}, []);

	const loadStudents = async () => {
		try {
			const data = await api<{
				students: StudentItem[];
				requests: StudentRequest[];
			}>('/teacher/students');

			setStudents(data.students);
			setRequests(data.requests);
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('조회 실패', messageOf(error));
		}

		setLoading(false);
	};

	const answerRequest = async (request: StudentRequest, approve: boolean) => {
		if (processingId) return;

		setProcessingId(request.id);

		try {
			await api(`/teacher/student-requests/${request.id}`, {
				body: { approve },
			});
			await loadStudents();

			Alert.alert(
				approve ? '등록 완료' : '거절 완료',
				approve
					? `${request.name ?? '학생'}님이 내 학생이 되었어요. ${request.course_name} 과제도 등록했어요.`
					: `${request.name ?? '학생'}님의 등록 요청을 거절했어요.`,
			);
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setProcessingId(null);
		}
	};

	const confirmReject = (request: StudentRequest) => {
		Alert.alert(
			'등록 요청을 거절할까요?',
			`${request.name ?? '학생'} · ${request.course_name}`,
			[
				{ text: '취소', style: 'cancel' },
				{
					text: '거절',
					style: 'destructive',
					onPress: () => void answerRequest(request, false),
				},
			],
		);
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color={P.teal} />
				<Text style={styles.loadingText}>내 학생 목록을 불러오는 중...</Text>
			</View>
		);
	}

	return (
		<View style={styles.container}>
			<Pressable style={styles.backButton} onPress={() => goBack('/teacher')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>👥</Text>
			<Text style={styles.title}>내 학생</Text>
			<Text style={styles.desc}>등록을 수락한 학생들이 여기에 모여요.</Text>

			<FlatList
				data={students}
				keyExtractor={(item) => item.id}
				contentContainerStyle={styles.list}
				ListHeaderComponent={
					<>
						{requests.map((request) => (
							<View key={request.id} style={styles.studentCard}>
								<Text style={styles.studentName}>
									💌 {request.name ?? '이름 없는 학생'}
								</Text>

								<Text style={styles.info}>신청 과정 {request.course_name}</Text>
								<Text style={styles.info}>📞 {request.phone ?? '-'}</Text>
								<Text style={styles.info}>🤿 레벨 {request.level ?? '-'}</Text>

								{request.memo ? (
									<Text style={styles.info}>📝 {request.memo}</Text>
								) : null}

								<View style={styles.actionRow}>
									<Pressable
										style={[styles.actionButton, styles.rejectButton]}
										disabled={processingId !== null}
										onPress={() => confirmReject(request)}>
										<Text style={styles.rejectText}>거절</Text>
									</Pressable>

									<Pressable
										style={styles.actionButton}
										disabled={processingId !== null}
										onPress={() => void answerRequest(request, true)}>
										<Text style={styles.approveText}>
											{processingId === request.id ? '처리 중...' : '등록 수락'}
										</Text>
									</Pressable>
								</View>
							</View>
						))}
					</>
				}
				ListEmptyComponent={
					<View style={styles.emptyBox}>
						<Text style={styles.emptyEmoji}>🌊</Text>
						<Text style={styles.emptyText}>아직 등록된 학생이 없어요.</Text>
					</View>
				}
				renderItem={({ item }) => {
					const student = item;

					return (
						<View style={styles.studentCard}>
							<Text style={styles.studentName}>
								{student.name ?? '이름 없는 학생'}
							</Text>

							<Text style={styles.info}>📞 {student.phone ?? '-'}</Text>
							{student.email ? (
								<Text style={styles.info}>📧 {student.email}</Text>
							) : null}
							<Text style={styles.info}>
								🦶 발 사이즈 {student.foot_size ?? '-'}
							</Text>
							<Text style={styles.info}>🤿 레벨 {student.level ?? '-'}</Text>

							{student.memo ? (
								<Text style={styles.memo}>메모: {student.memo}</Text>
							) : null}
						</View>
					);
				}}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		backgroundColor: P.mist,
		alignItems: 'center',
		justifyContent: 'center',
	},
	container: {
		flex: 1,
		backgroundColor: P.mist,
		padding: 24,
		paddingTop: 64,
	},
	actionRow: {
		flexDirection: 'row',
		gap: 8,
		marginTop: 12,
	},
	actionButton: {
		flex: 1,
		height: 46,
		borderRadius: 12,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	rejectButton: {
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
	loadingText: {
		marginTop: 12,
		color: P.muted,
		fontWeight: '500',
	},
	backButton: {
		alignSelf: 'flex-start',
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 12,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: P.line,
	},
	backText: {
		color: P.ink,
		fontWeight: '600',
	},
	emoji: {
		fontSize: 50,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 30,
		fontWeight: '700',
		color: P.ink,
		textAlign: 'center',
	},
	desc: {
		marginTop: 8,
		marginBottom: 24,
		fontSize: 15,
		color: P.muted,
		textAlign: 'center',
	},
	list: {
		paddingBottom: 40,
	},
	emptyBox: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 28,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: P.line,
	},
	emptyEmoji: {
		fontSize: 42,
		marginBottom: 8,
	},
	emptyText: {
		color: P.muted,
		fontWeight: '600',
	},
	studentCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 18,
		marginBottom: 14,
		borderWidth: 1,
		borderColor: P.line,
	},
	studentName: {
		fontSize: 19,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 10,
	},
	info: {
		fontSize: 14,
		color: P.muted,
		fontWeight: '500',
		marginBottom: 5,
	},
	memo: {
		marginTop: 8,
		backgroundColor: P.mist,
		borderRadius: 12,
		padding: 12,
		fontSize: 13,
		color: P.muted,
		lineHeight: 19,
	},
});
