import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Alert,
	FlatList,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type ScheduleRequest = {
	id: string;
	student_id: string;
	teacher_id: string;
	preferred_date: string;
	preferred_time: string;
	message: string | null;
	status: string;
	pool_id: string | null;
	pool_name: string | null;
	profiles: {
		name: string | null;
		phone: string | null;
	} | null;
};

export default function TeacherScheduleRequestsPage() {
	const [loading, setLoading] = useState(true);
	const [requests, setRequests] = useState<ScheduleRequest[]>([]);
	const [processingId, setProcessingId] = useState<string | null>(null);

	useEffect(() => {
		loadRequests();
	}, []);

	const loadRequests = async () => {
		setLoading(true);

		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			router.replace('/auth/login');
			return;
		}

		const { data, error } = await supabase
			.from('schedule_requests')
			.select(
				`
				id,
				student_id,
				teacher_id,
				preferred_date,
				preferred_time,
				message,
				status,
				pool_id,
				pool_name,
				profiles:student_id (
					name,
					phone
				)
			`,
			)
			.eq('teacher_id', user.id)
			.eq('status', 'pending')
			.order('created_at', { ascending: false });

		if (error) {
			Alert.alert('조회 실패', error.message);
			setLoading(false);
			return;
		}

		setRequests((data ?? []) as unknown as ScheduleRequest[]);
		setLoading(false);
	};

	const approveRequest = async (request: ScheduleRequest) => {
		if (processingId) return;

		setProcessingId(request.id);

		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			setProcessingId(null);
			router.replace('/auth/login');
			return;
		}

		const { error: lessonError } = await supabase.from('lessons').insert({
			teacher_id: user.id,
			student_id: request.student_id,
			schedule_request_id: request.id,
			pool_id: request.pool_id,
			pool_name: request.pool_name,
			lesson_date: request.preferred_date,
			lesson_time: request.preferred_time,
			status: 'scheduled',
		});

		if (lessonError) {
			setProcessingId(null);
			Alert.alert('수업 등록 실패', lessonError.message);
			return;
		}

		const { error: updateError } = await supabase
			.from('schedule_requests')
			.update({ status: 'approved' })
			.eq('id', request.id);

		setProcessingId(null);

		if (updateError) {
			Alert.alert('요청 상태 변경 실패', updateError.message);
			return;
		}

		setRequests((prev) => prev.filter((item) => item.id !== request.id));

		Alert.alert('승인 완료', '수업 일정이 캘린더에 등록되었어요.');
	};

	const rejectRequest = async (requestId: string) => {
		if (processingId) return;

		setProcessingId(requestId);

		const { error } = await supabase
			.from('schedule_requests')
			.update({ status: 'rejected' })
			.eq('id', requestId);

		setProcessingId(null);

		if (error) {
			Alert.alert('반려 실패', error.message);
			return;
		}

		setRequests((prev) => prev.filter((item) => item.id !== requestId));
		Alert.alert('반려 완료', '일정 요청을 반려했어요.');
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color="#34B6D8" />
				<Text style={styles.loadingText}>일정 요청을 확인 중...</Text>
			</View>
		);
	}

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<Pressable style={styles.backButton} onPress={() => router.back()}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>📅</Text>
			<Text style={styles.title}>일정 요청</Text>
			<Text style={styles.desc}>
				학생이 요청한 수업 일정을 확인하고 승인해 주세요.
			</Text>

			<View style={styles.summaryCard}>
				<Text style={styles.summaryLabel}>승인 대기</Text>
				<Text style={styles.summaryText}>
					<Text style={styles.summaryNumber}>{requests.length}</Text>
					건의 일정 요청이 있어요
				</Text>
			</View>

			<FlatList
				data={requests}
				keyExtractor={(item) => item.id}
				scrollEnabled={false}
				ListEmptyComponent={
					<View style={styles.emptyBox}>
						<Text style={styles.emptyEmoji}>🌊</Text>
						<Text style={styles.emptyText}>대기 중인 일정 요청이 없어요.</Text>
					</View>
				}
				renderItem={({ item }) => {
					const isProcessing = processingId === item.id;

					return (
						<View style={styles.requestCard}>
							<Text style={styles.studentName}>
								{item.profiles?.name ?? '이름 없는 학생'}
							</Text>

							<Text style={styles.info}>📍 {item.pool_name ?? '-'}</Text>
							<Text style={styles.info}>🗓 {item.preferred_date}</Text>
							<Text style={styles.info}>⏰ {item.preferred_time}</Text>
							<Text style={styles.info}>📞 {item.profiles?.phone ?? '-'}</Text>

							{item.message ? (
								<Text style={styles.memo}>{item.message}</Text>
							) : null}

							<View style={styles.actionRow}>
								<Pressable
									style={[styles.actionButton, styles.rejectButton]}
									onPress={() => rejectRequest(item.id)}
									disabled={isProcessing}>
									<Text style={styles.rejectText}>반려</Text>
								</Pressable>

								<Pressable
									style={[styles.actionButton, styles.approveButton]}
									onPress={() => approveRequest(item)}
									disabled={isProcessing}>
									<Text style={styles.approveText}>
										{isProcessing ? '처리 중...' : '승인하고 캘린더 등록'}
									</Text>
								</Pressable>
							</View>
						</View>
					);
				}}
			/>
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		backgroundColor: '#EAF9FF',
		alignItems: 'center',
		justifyContent: 'center',
	},
	container: {
		flex: 1,
		backgroundColor: '#EAF9FF',
	},
	content: {
		padding: 24,
		paddingTop: 64,
		paddingBottom: 40,
	},
	loadingText: {
		marginTop: 12,
		color: '#5C7C89',
		fontWeight: '700',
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
	emoji: {
		fontSize: 50,
		textAlign: 'center',
		marginBottom: 8,
	},
	title: {
		fontSize: 30,
		fontWeight: '900',
		color: '#1F4E5F',
		textAlign: 'center',
	},
	desc: {
		marginTop: 8,
		marginBottom: 20,
		fontSize: 15,
		color: '#5C7C89',
		textAlign: 'center',
		lineHeight: 22,
	},
	summaryCard: {
		backgroundColor: '#E8F8FC',
		borderRadius: 22,
		padding: 18,
		marginBottom: 18,
		borderWidth: 1,
		borderColor: '#CDEFF8',
	},
	summaryLabel: {
		fontSize: 13,
		fontWeight: '800',
		color: '#5C7C89',
		marginBottom: 6,
	},
	summaryText: {
		fontSize: 16,
		fontWeight: '800',
		color: '#31515C',
	},
	summaryNumber: {
		fontSize: 24,
		fontWeight: '900',
		color: '#34B6D8',
	},
	emptyBox: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 28,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	emptyEmoji: {
		fontSize: 42,
		marginBottom: 8,
	},
	emptyText: {
		color: '#7A9AA7',
		fontWeight: '800',
	},
	requestCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 18,
		marginBottom: 14,
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	studentName: {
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
	memo: {
		marginTop: 8,
		backgroundColor: '#F1FBFF',
		borderRadius: 14,
		padding: 12,
		fontSize: 13,
		color: '#526F7A',
		lineHeight: 19,
	},
	actionRow: {
		flexDirection: 'row',
		gap: 10,
		marginTop: 16,
	},
	actionButton: {
		flex: 1,
		minHeight: 48,
		borderRadius: 16,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 8,
	},
	rejectButton: {
		backgroundColor: '#FFE7E7',
	},
	approveButton: {
		backgroundColor: '#34B6D8',
	},
	rejectText: {
		color: '#D94343',
		fontSize: 15,
		fontWeight: '900',
	},
	approveText: {
		color: '#FFFFFF',
		fontSize: 14,
		fontWeight: '900',
		textAlign: 'center',
	},
});
