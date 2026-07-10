import {
	registerForPushNotificationsAsync,
	sendPushNotificationAsync,
} from '@/lib/pushNotifications';
import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Alert,
	Platform,
	Pressable,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type TeacherProfile = {
	id: string;
	name: string | null;
	email: string | null;
	phone: string | null;
	role: string | null;
	push_token: string | null;
};

type StudentProfile = {
	id: string;
	name: string | null;
	push_token: string | null;
};

type Pool = {
	id: string;
	name: string;
	area: string;
	city: string | null;
	max_depth: number | null;
};

type ScheduleRequestRow = {
	id: string;
	student_id: string;
	teacher_id: string;
	pool_id: string;
	lesson_type: string | null;
	requested_date: string;
	requested_session: string | null;
	requested_start_time: string | null;
	requested_end_time: string | null;
	memo: string | null;
	status: string;
	created_at: string;
	profiles: StudentProfile | StudentProfile[] | null;
	pools: Pool | Pool[] | null;
};

type ScheduleRequest = {
	id: string;
	student_id: string;
	teacher_id: string;
	pool_id: string;
	lesson_type: string | null;
	requested_date: string;
	requested_session: string | null;
	requested_start_time: string | null;
	requested_end_time: string | null;
	memo: string | null;
	status: string;
	created_at: string;
	student: StudentProfile | null;
	pool: Pool | null;
};

type DashboardCounts = {
	students: number;
	pools: number;
	pendingRequests: number;
};

function normalizeRelation<T>(value: T | T[] | null): T | null {
	if (!value) {
		return null;
	}

	if (Array.isArray(value)) {
		return value[0] ?? null;
	}

	return value;
}

function formatTime(value: string | null): string {
	if (!value) {
		return '';
	}

	return value.slice(0, 5);
}

function formatLessonType(value: string | null): string {
	switch (value) {
		case 'freediving':
			return '프리다이빙';

		case 'mermaid':
			return '머메이드';

		case 'scuba':
			return '스쿠버';

		default:
			return value ?? '-';
	}
}

function formatRequestTime(request: ScheduleRequest): string {
	if (
		request.requested_session &&
		request.requested_start_time &&
		request.requested_end_time
	) {
		return `${request.requested_session} ${formatTime(
			request.requested_start_time,
		)}~${formatTime(request.requested_end_time)}`;
	}

	if (request.requested_session) {
		return request.requested_session;
	}

	return '시간 협의';
}

function formatCreatedAt(value: string): string {
	const date = new Date(value);

	if (Number.isNaN(date.getTime())) {
		return '';
	}

	return new Intl.DateTimeFormat('ko-KR', {
		month: 'short',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
	}).format(date);
}

export default function TeacherHomePage() {
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [processingRequestId, setProcessingRequestId] = useState<string | null>(
		null,
	);

	const [profile, setProfile] = useState<TeacherProfile | null>(null);

	const [counts, setCounts] = useState<DashboardCounts>({
		students: 0,
		pools: 0,
		pendingRequests: 0,
	});

	const [scheduleRequests, setScheduleRequests] = useState<ScheduleRequest[]>(
		[],
	);

	useEffect(() => {
		void loadTeacherHome();
	}, []);

	const getCurrentUser = async () => {
		const {
			data: { user },
			error,
		} = await supabase.auth.getUser();

		if (error) {
			console.log('GET TEACHER USER ERROR:', error);
		}

		return user;
	};

	const registerTeacherPushToken = async (teacherId: string) => {
		try {
			/*
			 * Expo 웹에서는 앱 푸시 토큰을 발급할 수 없으므로
			 * 모바일 환경에서만 등록한다.
			 */
			if (Platform.OS === 'web') {
				console.log('TEACHER PUSH TOKEN SKIPPED: 웹 환경입니다.');
				return;
			}

			const pushToken = await registerForPushNotificationsAsync();

			console.log('TEACHER PUSH TOKEN:', pushToken);

			if (!pushToken) {
				console.log(
					'TEACHER PUSH TOKEN 없음: 알림 권한 또는 실제 기기를 확인해 주세요.',
				);
				return;
			}

			const { error } = await supabase
				.from('profiles')
				.update({
					push_token: pushToken,
				})
				.eq('id', teacherId);

			console.log(
				'SAVE TEACHER PUSH TOKEN ERROR:',
				JSON.stringify(error, null, 2),
			);

			if (error) {
				console.log('선생님 푸시 토큰 저장 실패:', error.message);
			}
		} catch (error) {
			/*
			 * 푸시 토큰 등록에 실패해도 선생님 홈은 정상적으로 보여야 한다.
			 */
			console.log('REGISTER TEACHER PUSH TOKEN ERROR:', error);
		}
	};

	const loadTeacherProfile = async (
		teacherId: string,
	): Promise<TeacherProfile> => {
		const { data, error } = await supabase
			.from('profiles')
			.select(
				`
				id,
				name,
				email,
				phone,
				role,
				push_token
			`,
			)
			.eq('id', teacherId)
			.single();

		console.log('TEACHER PROFILE:', data);
		console.log('TEACHER PROFILE ERROR:', JSON.stringify(error, null, 2));

		if (error) {
			throw new Error(error.message);
		}

		if (!data) {
			throw new Error('선생님 프로필을 찾지 못했어요.');
		}

		return data as TeacherProfile;
	};

	const loadDashboardCounts = async (teacherId: string) => {
		const [studentResult, poolResult, requestResult] = await Promise.all([
			supabase
				.from('teacher_students')
				.select('id', {
					count: 'exact',
					head: true,
				})
				.eq('teacher_id', teacherId),

			supabase
				.from('teacher_pools')
				.select('id', {
					count: 'exact',
					head: true,
				})
				.eq('teacher_id', teacherId),

			supabase
				.from('schedule_requests')
				.select('id', {
					count: 'exact',
					head: true,
				})
				.eq('teacher_id', teacherId)
				.eq('status', 'pending'),
		]);

		console.log('STUDENT COUNT ERROR:', JSON.stringify(studentResult.error));
		console.log('POOL COUNT ERROR:', JSON.stringify(poolResult.error));
		console.log('REQUEST COUNT ERROR:', JSON.stringify(requestResult.error));

		setCounts({
			students: studentResult.count ?? 0,
			pools: poolResult.count ?? 0,
			pendingRequests: requestResult.count ?? 0,
		});
	};

	const loadScheduleRequests = async (teacherId: string) => {
		const { data, error } = await supabase
			.from('schedule_requests')
			.select(
				`
				id,
				student_id,
				teacher_id,
				pool_id,
				lesson_type,
				requested_date,
				requested_session,
				requested_start_time,
				requested_end_time,
				memo,
				status,
				created_at,
				profiles:student_id (
					id,
					name,
					push_token
				),
				pools:pool_id (
					id,
					name,
					area,
					city,
					max_depth
				)
			`,
			)
			.eq('teacher_id', teacherId)
			.eq('status', 'pending')
			.order('requested_date', {
				ascending: true,
			})
			.order('created_at', {
				ascending: false,
			});

		console.log('TEACHER SCHEDULE REQUESTS:', data);
		console.log(
			'TEACHER SCHEDULE REQUESTS ERROR:',
			JSON.stringify(error, null, 2),
		);

		if (error) {
			throw new Error(error.message);
		}

		const normalized = ((data ?? []) as ScheduleRequestRow[]).map(
			(item): ScheduleRequest => ({
				id: item.id,
				student_id: item.student_id,
				teacher_id: item.teacher_id,
				pool_id: item.pool_id,
				lesson_type: item.lesson_type,
				requested_date: item.requested_date,
				requested_session: item.requested_session,
				requested_start_time: item.requested_start_time,
				requested_end_time: item.requested_end_time,
				memo: item.memo,
				status: item.status,
				created_at: item.created_at,
				student: normalizeRelation(item.profiles),
				pool: normalizeRelation(item.pools),
			}),
		);

		setScheduleRequests(normalized);
	};

	const loadTeacherHome = useCallback(async () => {
		try {
			setLoading(true);

			const user = await getCurrentUser();

			if (!user) {
				router.replace('/auth/login');
				return;
			}

			const teacherProfile = await loadTeacherProfile(user.id);

			if (teacherProfile.role !== 'teacher') {
				Alert.alert('접근할 수 없어요', '선생님 계정으로 로그인해 주세요.', [
					{
						text: '확인',
						onPress: () => router.replace('/'),
					},
				]);

				return;
			}

			setProfile(teacherProfile);

			/*
			 * 홈 조회를 막지 않도록 푸시 토큰 등록은
			 * 별도로 실행한다.
			 */
			void registerTeacherPushToken(user.id);

			await Promise.all([
				loadDashboardCounts(user.id),
				loadScheduleRequests(user.id),
			]);
		} catch (error) {
			console.log('LOAD TEACHER HOME ERROR:', error);

			Alert.alert(
				'조회 실패',
				error instanceof Error
					? error.message
					: '선생님 홈 정보를 불러오지 못했어요.',
			);
		} finally {
			setLoading(false);
		}
	}, []);

	const handleRefresh = async () => {
		try {
			setRefreshing(true);
			await loadTeacherHome();
		} finally {
			setRefreshing(false);
		}
	};

	const sendResultPushToStudent = async ({
		request,
		status,
	}: {
		request: ScheduleRequest;
		status: 'approved' | 'rejected';
	}) => {
		try {
			if (!request.student?.push_token) {
				console.log('SCHEDULE RESULT PUSH SKIPPED: 학생 push_token 없음');
				return;
			}

			const isApproved = status === 'approved';

			await sendPushNotificationAsync({
				to: request.student.push_token,
				title: isApproved
					? '일정 요청이 승인됐어요 ✅'
					: '일정 요청을 확인해 주세요',
				body: isApproved
					? `${profile?.name ?? '선생님'} 선생님이 ${
							request.requested_date
						} ${formatRequestTime(request)} 일정을 승인했어요.`
					: `${profile?.name ?? '선생님'} 선생님이 일정 요청을 승인하지 못했어요.`,
				data: {
					type: isApproved
						? 'schedule_request_approved'
						: 'schedule_request_rejected',
					requestId: request.id,
					status,
				},
			});
		} catch (error) {
			console.log('SEND SCHEDULE RESULT PUSH ERROR:', error);
		}
	};

	const updateScheduleRequestStatus = async (
		request: ScheduleRequest,
		status: 'approved' | 'rejected',
	) => {
		if (processingRequestId) {
			return;
		}

		try {
			setProcessingRequestId(request.id);

			const updatePayload =
				status === 'approved'
					? {
							status: 'approved',
							approved_at: new Date().toISOString(),
						}
					: {
							status: 'rejected',
							rejected_at: new Date().toISOString(),
						};

			const { error } = await supabase
				.from('schedule_requests')
				.update(updatePayload)
				.eq('id', request.id)
				.eq('teacher_id', request.teacher_id);

			console.log(
				'UPDATE SCHEDULE REQUEST ERROR:',
				JSON.stringify(error, null, 2),
			);

			if (error) {
				Alert.alert(
					status === 'approved' ? '승인 실패' : '거절 실패',
					error.message,
				);
				return;
			}

			await sendResultPushToStudent({
				request,
				status,
			});

			setScheduleRequests((current) =>
				current.filter((item) => item.id !== request.id),
			);

			setCounts((current) => ({
				...current,
				pendingRequests: Math.max(0, current.pendingRequests - 1),
			}));

			Alert.alert(
				status === 'approved' ? '일정 승인 완료' : '일정 거절 완료',
				status === 'approved'
					? `${request.student?.name ?? '학생'}님의 일정을 승인했어요.`
					: `${request.student?.name ?? '학생'}님의 일정 요청을 거절했어요.`,
			);
		} catch (error) {
			console.log('UPDATE SCHEDULE REQUEST STATUS ERROR:', error);

			Alert.alert(
				'처리 실패',
				error instanceof Error
					? error.message
					: '일정 요청을 처리하지 못했어요.',
			);
		} finally {
			setProcessingRequestId(null);
		}
	};

	const confirmApprove = (request: ScheduleRequest) => {
		Alert.alert(
			'일정을 승인할까요?',
			`${request.student?.name ?? '학생'} · ${
				request.requested_date
			} · ${formatRequestTime(request)}`,
			[
				{
					text: '취소',
					style: 'cancel',
				},
				{
					text: '승인',
					onPress: () => void updateScheduleRequestStatus(request, 'approved'),
				},
			],
		);
	};

	const confirmReject = (request: ScheduleRequest) => {
		Alert.alert(
			'일정 요청을 거절할까요?',
			'거절하면 학생에게 결과 알림이 전송돼요.',
			[
				{
					text: '취소',
					style: 'cancel',
				},
				{
					text: '거절',
					style: 'destructive',
					onPress: () => void updateScheduleRequestStatus(request, 'rejected'),
				},
			],
		);
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color="#34B6D8" />

				<Text style={styles.loadingText}>선생님 정보를 불러오는 중...</Text>
			</View>
		);
	}

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			refreshControl={
				<RefreshControl
					refreshing={refreshing}
					onRefresh={() => void handleRefresh()}
					tintColor="#34B6D8"
				/>
			}>
			<Pressable
				style={styles.settingsButton}
				onPress={() => router.push('/settings')}>
				<Text style={styles.settingsText}>⚙️ 설정</Text>
			</Pressable>

			<Text style={styles.emoji}>🏊‍♀️</Text>
			<Text style={styles.title}>선생님 홈</Text>

			<Text style={styles.description}>
				{profile?.name
					? `${profile.name} 선생님, 오늘 수업도 안전하게 진행해요!`
					: '오늘 수업도 안전하게 진행해요!'}
			</Text>

			<View style={styles.summaryGrid}>
				<Pressable
					style={styles.summaryCard}
					onPress={() => router.push('/teacher/students')}>
					<Text style={styles.summaryEmoji}>👥</Text>
					<Text style={styles.summaryNumber}>{counts.students}</Text>
					<Text style={styles.summaryLabel}>등록 학생</Text>
				</Pressable>

				<Pressable
					style={styles.summaryCard}
					onPress={() => router.push('/teacher/pools')}>
					<Text style={styles.summaryEmoji}>🤿</Text>
					<Text style={styles.summaryNumber}>{counts.pools}</Text>
					<Text style={styles.summaryLabel}>활동 풀장</Text>
				</Pressable>

				<View style={styles.summaryCard}>
					<Text style={styles.summaryEmoji}>📅</Text>
					<Text style={styles.summaryNumber}>{counts.pendingRequests}</Text>
					<Text style={styles.summaryLabel}>일정 요청</Text>
				</View>
			</View>

			<View style={styles.menuCard}>
				<Text style={styles.cardTitle}>빠른 메뉴</Text>

				<Pressable
					style={styles.menuButton}
					onPress={() => router.push('/teacher/students')}>
					<View style={styles.menuIcon}>
						<Text style={styles.menuIconText}>👥</Text>
					</View>

					<View style={styles.menuTextBox}>
						<Text style={styles.menuTitle}>학생 관리</Text>
						<Text style={styles.menuDescription}>
							학생 목록과 수행 과제를 관리해요.
						</Text>
					</View>

					<Text style={styles.menuArrow}>›</Text>
				</Pressable>

				<Pressable
					style={styles.menuButton}
					onPress={() => router.push('/teacher/pools')}>
					<View style={styles.menuIcon}>
						<Text style={styles.menuIconText}>🏊</Text>
					</View>

					<View style={styles.menuTextBox}>
						<Text style={styles.menuTitle}>활동 풀장 관리</Text>
						<Text style={styles.menuDescription}>
							학생에게 표시할 수업 풀장을 선택해요.
						</Text>
					</View>

					<Text style={styles.menuArrow}>›</Text>
				</Pressable>
			</View>

			<View style={styles.requestSection}>
				<View style={styles.sectionHeader}>
					<View>
						<Text style={styles.cardTitle}>새로운 일정 요청</Text>

						<Text style={styles.sectionDescription}>
							학생이 보낸 수업 일정 요청이에요.
						</Text>
					</View>

					<View style={styles.requestCountBadge}>
						<Text style={styles.requestCountText}>
							{scheduleRequests.length}
						</Text>
					</View>
				</View>

				{scheduleRequests.length === 0 ? (
					<View style={styles.emptyRequestCard}>
						<Text style={styles.emptyEmoji}>🌊</Text>
						<Text style={styles.emptyTitle}>대기 중인 일정 요청이 없어요</Text>
						<Text style={styles.emptyText}>
							학생이 일정을 요청하면 이곳에 표시돼요.
						</Text>
					</View>
				) : (
					scheduleRequests.map((request) => {
						const isProcessing = processingRequestId === request.id;

						return (
							<View key={request.id} style={styles.requestCard}>
								<View style={styles.requestTopRow}>
									<View style={styles.studentAvatar}>
										<Text style={styles.studentAvatarText}>🤿</Text>
									</View>

									<View style={styles.requestTitleBox}>
										<Text style={styles.studentName}>
											{request.student?.name ?? '학생'}
										</Text>

										<Text style={styles.requestCreatedAt}>
											{formatCreatedAt(request.created_at)}
										</Text>
									</View>

									<View style={styles.pendingBadge}>
										<Text style={styles.pendingBadgeText}>대기</Text>
									</View>
								</View>

								<View style={styles.requestDetails}>
									<View style={styles.detailRow}>
										<Text style={styles.detailLabel}>📍 풀장</Text>

										<Text style={styles.detailValue}>
											{request.pool?.name ?? '-'}
										</Text>
									</View>

									<View style={styles.detailRow}>
										<Text style={styles.detailLabel}>📆 날짜</Text>

										<Text style={styles.detailValue}>
											{request.requested_date}
										</Text>
									</View>

									<View style={styles.detailRow}>
										<Text style={styles.detailLabel}>⏰ 시간</Text>

										<Text style={styles.detailValue}>
											{formatRequestTime(request)}
										</Text>
									</View>

									<View style={styles.detailRow}>
										<Text style={styles.detailLabel}>🫧 종류</Text>

										<Text style={styles.detailValue}>
											{formatLessonType(request.lesson_type)}
										</Text>
									</View>
								</View>

								{request.memo ? (
									<View style={styles.memoCard}>
										<Text style={styles.memoLabel}>학생 요청사항</Text>

										<Text style={styles.memoText}>{request.memo}</Text>
									</View>
								) : null}

								<View style={styles.actionRow}>
									<Pressable
										style={[
											styles.rejectButton,
											isProcessing && styles.disabledButton,
										]}
										onPress={() => confirmReject(request)}
										disabled={isProcessing}>
										<Text style={styles.rejectButtonText}>거절</Text>
									</Pressable>

									<Pressable
										style={[
											styles.approveButton,
											isProcessing && styles.disabledButton,
										]}
										onPress={() => confirmApprove(request)}
										disabled={isProcessing}>
										{isProcessing ? (
											<ActivityIndicator size="small" color="#FFFFFF" />
										) : (
											<Text style={styles.approveButtonText}>일정 승인</Text>
										)}
									</Pressable>
								</View>
							</View>
						);
					})
				)}
			</View>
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
		paddingHorizontal: 24,
		paddingTop: 76,
		paddingBottom: 48,
	},
	loadingText: {
		marginTop: 12,
		fontSize: 14,
		fontWeight: '700',
		color: '#5C7C89',
	},
	settingsButton: {
		position: 'absolute',
		top: 56,
		right: 20,
		zIndex: 10,
		backgroundColor: '#FFFFFF',
		borderRadius: 14,
		paddingHorizontal: 14,
		paddingVertical: 9,
	},
	settingsText: {
		fontWeight: '800',
		color: '#31515C',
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
	description: {
		marginTop: 8,
		marginBottom: 22,
		fontSize: 15,
		lineHeight: 22,
		fontWeight: '600',
		color: '#5C7C89',
		textAlign: 'center',
	},
	summaryGrid: {
		flexDirection: 'row',
		gap: 10,
		marginBottom: 18,
	},
	summaryCard: {
		flex: 1,
		minHeight: 126,
		backgroundColor: '#FFFFFF',
		borderRadius: 22,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 8,
	},
	summaryEmoji: {
		fontSize: 24,
		marginBottom: 6,
	},
	summaryNumber: {
		fontSize: 25,
		fontWeight: '900',
		color: '#34B6D8',
	},
	summaryLabel: {
		marginTop: 3,
		fontSize: 12,
		fontWeight: '800',
		color: '#6B8B97',
		textAlign: 'center',
	},
	menuCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 26,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		padding: 20,
		marginBottom: 18,
	},
	cardTitle: {
		fontSize: 19,
		fontWeight: '900',
		color: '#1F4E5F',
	},
	menuButton: {
		marginTop: 14,
		backgroundColor: '#F5FCFF',
		borderRadius: 19,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		padding: 14,
		flexDirection: 'row',
		alignItems: 'center',
	},
	menuIcon: {
		width: 46,
		height: 46,
		borderRadius: 15,
		backgroundColor: '#E8F8FC',
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 12,
	},
	menuIconText: {
		fontSize: 23,
	},
	menuTextBox: {
		flex: 1,
	},
	menuTitle: {
		fontSize: 15,
		fontWeight: '900',
		color: '#31515C',
	},
	menuDescription: {
		marginTop: 4,
		fontSize: 12,
		lineHeight: 18,
		fontWeight: '700',
		color: '#7B98A2',
	},
	menuArrow: {
		marginLeft: 8,
		fontSize: 28,
		fontWeight: '700',
		color: '#9ABCC6',
	},
	requestSection: {
		marginTop: 2,
	},
	sectionHeader: {
		marginBottom: 12,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	sectionDescription: {
		marginTop: 4,
		fontSize: 13,
		fontWeight: '700',
		color: '#7B98A2',
	},
	requestCountBadge: {
		minWidth: 32,
		height: 32,
		borderRadius: 16,
		backgroundColor: '#34B6D8',
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 8,
	},
	requestCountText: {
		color: '#FFFFFF',
		fontWeight: '900',
	},
	emptyRequestCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		padding: 26,
		alignItems: 'center',
	},
	emptyEmoji: {
		fontSize: 40,
		marginBottom: 9,
	},
	emptyTitle: {
		fontSize: 16,
		fontWeight: '900',
		color: '#31515C',
		textAlign: 'center',
	},
	emptyText: {
		marginTop: 6,
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '700',
		color: '#7B98A2',
		textAlign: 'center',
	},
	requestCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		padding: 18,
		marginBottom: 12,
	},
	requestTopRow: {
		flexDirection: 'row',
		alignItems: 'center',
	},
	studentAvatar: {
		width: 46,
		height: 46,
		borderRadius: 16,
		backgroundColor: '#E8F8FC',
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 11,
	},
	studentAvatarText: {
		fontSize: 23,
	},
	requestTitleBox: {
		flex: 1,
	},
	studentName: {
		fontSize: 16,
		fontWeight: '900',
		color: '#31515C',
	},
	requestCreatedAt: {
		marginTop: 3,
		fontSize: 11,
		fontWeight: '700',
		color: '#91AAB3',
	},
	pendingBadge: {
		backgroundColor: '#FFF7D6',
		borderRadius: 999,
		paddingHorizontal: 10,
		paddingVertical: 6,
	},
	pendingBadgeText: {
		fontSize: 11,
		fontWeight: '900',
		color: '#8A6A00',
	},
	requestDetails: {
		marginTop: 15,
		backgroundColor: '#F6FCFE',
		borderRadius: 17,
		padding: 14,
		gap: 10,
	},
	detailRow: {
		flexDirection: 'row',
		alignItems: 'flex-start',
	},
	detailLabel: {
		width: 74,
		fontSize: 13,
		fontWeight: '900',
		color: '#60808B',
	},
	detailValue: {
		flex: 1,
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '800',
		color: '#31515C',
	},
	memoCard: {
		marginTop: 12,
		backgroundColor: '#FFF9E9',
		borderRadius: 16,
		borderWidth: 1,
		borderColor: '#FFE5A3',
		padding: 13,
	},
	memoLabel: {
		fontSize: 11,
		fontWeight: '900',
		color: '#8A6A00',
	},
	memoText: {
		marginTop: 5,
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '700',
		color: '#765F24',
	},
	actionRow: {
		marginTop: 14,
		flexDirection: 'row',
		gap: 10,
	},
	rejectButton: {
		flex: 1,
		minHeight: 48,
		borderRadius: 16,
		backgroundColor: '#FFF3F3',
		borderWidth: 1,
		borderColor: '#FFD3D3',
		alignItems: 'center',
		justifyContent: 'center',
	},
	rejectButtonText: {
		fontSize: 14,
		fontWeight: '900',
		color: '#C44C4C',
	},
	approveButton: {
		flex: 2,
		minHeight: 48,
		borderRadius: 16,
		backgroundColor: '#34B6D8',
		alignItems: 'center',
		justifyContent: 'center',
	},
	approveButtonText: {
		fontSize: 14,
		fontWeight: '900',
		color: '#FFFFFF',
	},
	disabledButton: {
		opacity: 0.55,
	},
});
