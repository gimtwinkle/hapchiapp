import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { registerAndSavePushToken } from '@/lib/pushNotifications';
import { WebPushCard } from '@/components/web-push-card';
import { OceanHeader } from '@/components/ocean';
import { AdminCard } from '@/components/admin-card';
import { api, getMe, homeOf, isSignedOut, messageOf } from '@/lib/api';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Platform,
	Pressable,
	RefreshControl,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type ScheduleRequest = {
	id: string;
	lesson_type: string | null;
	requested_date: string;
	requested_session: string | null;
	requested_start_time: string | null;
	requested_end_time: string | null;
	memo: string | null;
	created_at: string;
	student_name: string | null;
	pool_name: string;
};

type TeacherHome = {
	name: string;
	counts: {
		students: number;
		pools: number;
		studentRequests: number;
		taskRequests: number;
	};
	requests: ScheduleRequest[];
};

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

	const [home, setHome] = useState<TeacherHome | null>(null);

	useEffect(() => {
		void loadTeacherHome();
		void registerAndSavePushToken();
	}, []);

	const loadTeacherHome = useCallback(async () => {
		try {
			setLoading(true);

			const me = await getMe();

			if (me.role !== 'teacher') {
				Alert.alert('접근할 수 없어요', '선생님 계정으로 로그인해 주세요.', [
					{
						text: '확인',
						onPress: () => router.replace('/'),
					},
				]);

				return;
			}

			if (me.teacher_status !== 'approved') {
				router.replace(homeOf(me));
				return;
			}

			setHome(await api<TeacherHome>('/teacher/home'));
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('조회 실패', messageOf(error));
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

	const updateScheduleRequestStatus = async (
		request: ScheduleRequest,
		status: 'approved' | 'rejected',
	) => {
		if (processingRequestId) {
			return;
		}

		try {
			setProcessingRequestId(request.id);

			await api(`/teacher/schedule-requests/${request.id}`, {
				body: { approve: status === 'approved' },
			});

			setHome(
				(current) =>
					current && {
						...current,
						requests: current.requests.filter((item) => item.id !== request.id),
					},
			);

			Alert.alert(
				status === 'approved' ? '일정 승인 완료' : '일정 거절 완료',
				status === 'approved'
					? `${request.student_name ?? '학생'}님의 일정을 승인했어요.`
					: `${request.student_name ?? '학생'}님의 일정 요청을 거절했어요.`,
			);
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		} finally {
			setProcessingRequestId(null);
		}
	};

	const confirmApprove = (request: ScheduleRequest) => {
		Alert.alert(
			'일정을 승인할까요?',
			`${request.student_name ?? '학생'} · ${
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

	const counts = home?.counts;
	const scheduleRequests = home?.requests ?? [];

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color={P.teal} />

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
					tintColor={P.teal}
				/>
			}>
			<OceanHeader
				title="선생님 홈"
				text={
					home?.name
						? `${home.name} 선생님, 오늘 수업도 안전하게 진행해요!`
						: '오늘 수업도 안전하게 진행해요!'
				}>
				{/* 웹에서는 당겨서 새로고침(RefreshControl)이 동작하지 않는다. */}
				{Platform.OS === 'web' ? (
					<Pressable
						role="button"
						style={styles.settingsButton}
						onPress={() => void handleRefresh()}>
						<Text style={styles.settingsText}>새로고침</Text>
					</Pressable>
				) : null}
				<Pressable
					role="button"
					style={styles.settingsButton}
					onPress={() => router.push('/settings')}>
					<Text style={styles.settingsText}>설정</Text>
				</Pressable>
			</OceanHeader>

			<WebPushCard ask />
			<AdminCard />

			<View style={styles.summaryGrid}>
				<Pressable
					style={styles.summaryCard}
					onPress={() => router.push('/teacher/students')}>
					<Text style={styles.summaryEmoji}>👥</Text>
					<Text style={styles.summaryNumber}>{counts?.students ?? 0}</Text>
					<Text style={styles.summaryLabel}>등록 학생</Text>
				</Pressable>

				<Pressable
					style={styles.summaryCard}
					onPress={() => router.push('/teacher/pools')}>
					<Text style={styles.summaryEmoji}>🤿</Text>
					<Text style={styles.summaryNumber}>{counts?.pools ?? 0}</Text>
					<Text style={styles.summaryLabel}>활동 풀장</Text>
				</Pressable>

				<View style={styles.summaryCard}>
					<Text style={styles.summaryEmoji}>📅</Text>
					<Text style={styles.summaryNumber}>{scheduleRequests.length}</Text>
					<Text style={styles.summaryLabel}>일정 요청</Text>
				</View>
			</View>

			<View style={styles.menuCard}>
				<Text style={styles.cardTitle}>빠른 메뉴</Text>

				<Pressable
					role="button"
					style={styles.menuButton}
					onPress={() => router.push('/timetable')}>
					<View style={styles.menuIcon}>
						<Text style={styles.menuIconText}>🗓️</Text>
					</View>

					<View style={styles.menuTextBox}>
						<Text style={styles.menuTitle}>수업 시간표</Text>
						<Text style={styles.menuDescription}>
							승인한 수업을 날짜순으로 봐요.
						</Text>
					</View>

					<Text style={styles.menuArrow}>›</Text>
				</Pressable>

				<Pressable
					style={styles.menuButton}
					onPress={() => router.push('/teacher/students')}>
					<View style={styles.menuIcon}>
						<Text style={styles.menuIconText}>👥</Text>
					</View>

					<View style={styles.menuTextBox}>
						<Text style={styles.menuTitle}>학생 관리</Text>
						<Text style={styles.menuDescription}>
							{counts?.studentRequests
								? `새로운 등록 요청이 ${counts.studentRequests}건 있어요.`
								: '학생 목록과 등록 요청을 관리해요.'}
						</Text>
					</View>

					<Text style={styles.menuArrow}>›</Text>
				</Pressable>

				<Pressable
					style={styles.menuButton}
					onPress={() => router.push('/teacher/task-requests')}>
					<View style={styles.menuIcon}>
						<Text style={styles.menuIconText}>✅</Text>
					</View>

					<View style={styles.menuTextBox}>
						<Text style={styles.menuTitle}>과제 승인</Text>
						<Text style={styles.menuDescription}>
							{counts?.taskRequests
								? `확인할 과제가 ${counts.taskRequests}개 있어요.`
								: '학생이 완료한 과제를 확인해요.'}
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

				<Pressable
					role="button"
					style={styles.menuButton}
					onPress={() => router.push('/teacher/brand')}>
					<View style={styles.menuIcon}>
						<Text style={styles.menuIconText}>🏷️</Text>
					</View>

					<View style={styles.menuTextBox}>
						<Text style={styles.menuTitle}>우리 단체 앱</Text>
						<Text style={styles.menuDescription}>
							단체 이름과 로고로 앱을 설치할 수 있어요.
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
											{request.student_name ?? '학생'}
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
											{request.pool_name}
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
	settingsButton: {
		paddingHorizontal: 14,
		paddingVertical: 10,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.35)',
		backgroundColor: 'rgba(255,255,255,0.16)',
	},
	settingsText: {
		fontSize: 14,
		fontWeight: '600',
		color: '#FFFFFF',
	},
	center: {
		flex: 1,
		backgroundColor: P.mist,
		alignItems: 'center',
		justifyContent: 'center',
	},
	container: {
		flex: 1,
		backgroundColor: P.mist,
	},
	content: {
		paddingHorizontal: 24,
		paddingTop: 0,
		paddingBottom: 48,
	},
	loadingText: {
		marginTop: 12,
		fontSize: 14,
		fontWeight: '500',
		color: P.muted,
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
		borderRadius: 20,
		borderWidth: 1,
		borderColor: P.line,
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
		fontWeight: '700',
		color: P.teal,
	},
	summaryLabel: {
		marginTop: 3,
		fontSize: 12,
		fontWeight: '600',
		color: P.muted,
		textAlign: 'center',
	},
	menuCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		borderWidth: 1,
		borderColor: P.line,
		padding: 20,
		marginBottom: 18,
	},
	cardTitle: {
		fontSize: 19,
		fontWeight: '700',
		color: P.ink,
	},
	menuButton: {
		marginTop: 14,
		backgroundColor: P.mist,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		padding: 14,
		flexDirection: 'row',
		alignItems: 'center',
	},
	menuIcon: {
		width: 46,
		height: 46,
		borderRadius: 12,
		backgroundColor: P.tint,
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
		fontWeight: '700',
		color: P.ink,
	},
	menuDescription: {
		marginTop: 4,
		fontSize: 12,
		lineHeight: 18,
		fontWeight: '500',
		color: P.muted,
	},
	menuArrow: {
		marginLeft: 8,
		fontSize: 28,
		fontWeight: '500',
		color: P.placeholder,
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
		fontWeight: '500',
		color: P.muted,
	},
	requestCountBadge: {
		minWidth: 32,
		height: 32,
		borderRadius: 12,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 8,
	},
	requestCountText: {
		color: '#FFFFFF',
		fontWeight: '700',
	},
	emptyRequestCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		borderWidth: 1,
		borderColor: P.line,
		padding: 26,
		alignItems: 'center',
	},
	emptyEmoji: {
		fontSize: 40,
		marginBottom: 9,
	},
	emptyTitle: {
		fontSize: 16,
		fontWeight: '700',
		color: P.ink,
		textAlign: 'center',
	},
	emptyText: {
		marginTop: 6,
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '500',
		color: P.muted,
		textAlign: 'center',
	},
	requestCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		borderWidth: 1,
		borderColor: P.line,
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
		borderRadius: 12,
		backgroundColor: P.tint,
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
		fontWeight: '700',
		color: P.ink,
	},
	requestCreatedAt: {
		marginTop: 3,
		fontSize: 11,
		fontWeight: '500',
		color: P.muted,
	},
	pendingBadge: {
		backgroundColor: '#FFF7D6',
		borderRadius: 999,
		paddingHorizontal: 10,
		paddingVertical: 6,
	},
	pendingBadgeText: {
		fontSize: 11,
		fontWeight: '700',
		color: '#8A6A00',
	},
	requestDetails: {
		marginTop: 15,
		backgroundColor: P.mist,
		borderRadius: 14,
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
		fontWeight: '700',
		color: P.muted,
	},
	detailValue: {
		flex: 1,
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '600',
		color: P.ink,
	},
	memoCard: {
		marginTop: 12,
		backgroundColor: '#FFF9E9',
		borderRadius: 12,
		borderWidth: 1,
		borderColor: '#FFE5A3',
		padding: 13,
	},
	memoLabel: {
		fontSize: 11,
		fontWeight: '700',
		color: '#8A6A00',
	},
	memoText: {
		marginTop: 5,
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '500',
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
		borderRadius: 12,
		backgroundColor: '#FFF3F3',
		borderWidth: 1,
		borderColor: '#FFD3D3',
		alignItems: 'center',
		justifyContent: 'center',
	},
	rejectButtonText: {
		fontSize: 14,
		fontWeight: '700',
		color: '#C44C4C',
	},
	approveButton: {
		flex: 2,
		minHeight: 48,
		borderRadius: 12,
		backgroundColor: P.teal,
		alignItems: 'center',
		justifyContent: 'center',
	},
	approveButtonText: {
		fontSize: 14,
		fontWeight: '700',
		color: '#FFFFFF',
	},
	disabledButton: {
		opacity: 0.55,
	},
});
