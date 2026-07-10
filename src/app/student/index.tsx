import {
	registerForPushNotificationsAsync,
	sendPushNotificationAsync,
} from '@/lib/pushNotifications';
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

type Profile = {
	name: string | null;
	phone: string | null;
	foot_size: string | null;
	role: string | null;
};

type PendingRequest = {
	id: string;
	status: string;
	course_code: string | null;
	courses: { name: string | null } | null;
	profiles: { name: string | null } | null;
};

type TeacherLink = {
	id: string;
	teacher_id: string;
	created_at: string;
	profiles: {
		name: string | null;
		phone: string | null;
		email: string | null;
	} | null;
};

type StudentTask = {
	id: string;
	status: 'todo' | 'pending_approval' | 'done';
	checked_at: string | null;
	approval_requested_at: string | null;
	approved_at: string | null;
	courses: {
		name: string | null;
		code: string | null;
	} | null;
	course_tasks: {
		title: string | null;
		description: string | null;
		target_value: string | null;
		sort_order: number | null;
	} | null;
};

type TaskInfoForPush = {
	teacher_id: string;
	course_tasks: {
		title: string | null;
	} | null;
};

export default function StudentHomePage() {
	const [loading, setLoading] = useState(true);
	const [requestingTaskId, setRequestingTaskId] = useState<string | null>(null);
	const [profile, setProfile] = useState<Profile | null>(null);
	const [pendingRequest, setPendingRequest] = useState<PendingRequest | null>(
		null,
	);
	const [teacherLink, setTeacherLink] = useState<TeacherLink | null>(null);
	const [tasks, setTasks] = useState<StudentTask[]>([]);

	useEffect(() => {
		loadStudentHome();
	}, []);

	const loadStudentHome = async () => {
		setLoading(true);

		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			router.replace('/auth/login');
			return;
		}

		const { data: profileData, error: profileError } = await supabase
			.from('profiles')
			.select('name, phone, foot_size, role')
			.eq('id', user.id)
			.single();

		console.log('PROFILE ERROR:', JSON.stringify(profileError));

		if (profileError || !profileData) {
			setLoading(false);
			showProfileAlert();
			return;
		}

		if (profileData.role !== 'student') {
			router.replace('/');
			return;
		}

		setProfile(profileData);

		const pushToken = await registerForPushNotificationsAsync();

		if (pushToken) {
			await supabase
				.from('profiles')
				.update({ push_token: pushToken })
				.eq('id', user.id);
		}

		await loadPendingRequest(user.id);
		await loadTeacherLink(user.id);
		await loadStudentTasks(user.id);

		const isMissingRequiredInfo =
			!profileData.name ||
			!profileData.phone ||
			!user.email ||
			!profileData.foot_size;

		if (isMissingRequiredInfo) {
			showProfileAlert();
		}

		setLoading(false);
	};

	const loadPendingRequest = async (studentId: string) => {
		const { data, error } = await supabase
			.from('teacher_requests')
			.select(
				`
				id,
				status,
				course_code,
				courses:course_id (name),
				profiles:teacher_id (name)
			`,
			)
			.eq('student_id', studentId)
			.eq('status', 'pending')
			.order('created_at', { ascending: false })
			.limit(1)
			.maybeSingle();

		console.log('PENDING REQUEST:', data);
		console.log('PENDING REQUEST ERROR:', JSON.stringify(error));

		if (error) {
			setPendingRequest(null);
			return;
		}

		setPendingRequest(data as PendingRequest | null);
	};

	const loadTeacherLink = async (studentId: string) => {
		const { data, error } = await supabase
			.from('teacher_students')
			.select(
				`
				id,
				teacher_id,
				created_at,
				profiles:teacher_id (
					name,
					phone,
					email
				)
			`,
			)
			.eq('student_id', studentId)
			.order('created_at', { ascending: false })
			.limit(1)
			.maybeSingle();

		console.log('TEACHER LINK:', data);
		console.log('TEACHER LINK ERROR:', JSON.stringify(error));

		if (error) {
			setTeacherLink(null);
			return;
		}

		setTeacherLink(data as TeacherLink | null);
	};

	const loadStudentTasks = async (studentId: string) => {
		const { data, error } = await supabase
			.from('student_tasks')
			.select(
				`
				id,
				status,
				checked_at,
				approval_requested_at,
				approved_at,
				courses:course_id (
					name,
					code
				),
				course_tasks:course_task_id (
					title,
					description,
					target_value,
					sort_order
				)
			`,
			)
			.eq('student_id', studentId)
			.order('created_at', { ascending: true });

		console.log('STUDENT TASKS:', data);
		console.log('STUDENT TASKS ERROR:', JSON.stringify(error));

		if (error) {
			setTasks([]);
			return;
		}

		setTasks((data ?? []) as unknown as StudentTask[]);
	};

	const sendTaskApprovalPushToTeacher = async (taskId: string) => {
		const { data: taskInfo, error: taskInfoError } = await supabase
			.from('student_tasks')
			.select(
				`
				teacher_id,
				course_tasks:course_task_id (
					title
				)
			`,
			)
			.eq('id', taskId)
			.single();

		console.log('TASK INFO FOR PUSH:', taskInfo);
		console.log('TASK INFO FOR PUSH ERROR:', JSON.stringify(taskInfoError));

		if (taskInfoError || !taskInfo) return;

		const safeTaskInfo = taskInfo as unknown as TaskInfoForPush;

		const { data: teacherProfile, error: teacherProfileError } = await supabase
			.from('profiles')
			.select('push_token')
			.eq('id', safeTaskInfo.teacher_id)
			.single();

		console.log('TEACHER PUSH PROFILE:', teacherProfile);
		console.log(
			'TEACHER PUSH PROFILE ERROR:',
			JSON.stringify(teacherProfileError),
		);

		if (teacherProfileError || !teacherProfile?.push_token) {
			console.log('선생님 push_token 없음: 웹이거나 아직 토큰 저장 전입니다.');
			return;
		}

		await sendPushNotificationAsync({
			to: teacherProfile.push_token,
			title: '과제 승인 요청이 왔어요 ✅',
			body: `${profile?.name ?? '학생'}님이 "${
				safeTaskInfo.course_tasks?.title ?? '과제'
			}" 완료 승인을 요청했어요.`,
			data: {
				type: 'task_approval_requested',
				taskId,
			},
		});
	};

	const requestTaskApproval = async (taskId: string) => {
		if (requestingTaskId) return;

		setRequestingTaskId(taskId);

		const { error } = await supabase
			.from('student_tasks')
			.update({
				status: 'pending_approval',
				approval_requested_at: new Date().toISOString(),
			})
			.eq('id', taskId);

		console.log('TASK APPROVAL REQUEST ERROR:', JSON.stringify(error));

		setRequestingTaskId(null);

		if (error) {
			Alert.alert('요청 실패', error.message);
			return;
		}

		await sendTaskApprovalPushToTeacher(taskId);

		Alert.alert('요청 완료', '선생님께 과제 완료 승인 요청을 보냈어요.');
		loadStudentHome();
	};

	const showProfileAlert = () => {
		Alert.alert(
			'정보 입력이 필요해요',
			'자격증 발급과 수업 진행에 필요한 정보예요.\n이름, 전화번호, 발 사이즈를 입력해 주세요.',
			[
				{ text: '나중에', style: 'cancel' },
				{
					text: '입력하기',
					onPress: () => router.push('/student/find-teacher'),
				},
			],
		);
	};

	const completedCount = tasks.filter((task) => task.status === 'done').length;
	const totalCount = tasks.length;
	const progressPercent =
		totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
	const courseName = tasks[0]?.courses?.name ?? null;

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color="#34B6D8" />
				<Text style={styles.loadingText}>학생 정보를 확인 중...</Text>
			</View>
		);
	}

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<Pressable
				style={styles.settingsButton}
				onPress={() => router.push('/settings')}>
				<Text style={styles.settingsText}>⚙️ 설정</Text>
			</Pressable>

			<Text style={styles.emoji}>🤿</Text>
			<Text style={styles.title}>학생 홈</Text>

			<Text style={styles.desc}>
				{profile?.name
					? `${profile.name}님, 오늘도 안전하게 다이빙해요!`
					: '오늘도 안전하게 다이빙해요!'}
			</Text>

			{pendingRequest ? (
				<View style={styles.pendingBanner}>
					<Text style={styles.pendingEmoji}>💌</Text>
					<View style={styles.pendingContent}>
						<Text style={styles.pendingTitle}>등록 요청 확인 중</Text>
						<Text style={styles.pendingText}>
							{pendingRequest.profiles?.name ?? '선생님'} 선생님이 요청을 확인
							중이에요.
						</Text>
						<Text style={styles.pendingSubText}>
							신청 과정:{' '}
							{pendingRequest.courses?.name ??
								pendingRequest.course_code ??
								'-'}
						</Text>
					</View>
				</View>
			) : null}

			{teacherLink ? (
				<View style={styles.card}>
					<Text style={styles.cardTitle}>👨‍🏫 내 선생님</Text>
					<Text style={styles.teacherName}>
						{teacherLink.profiles?.name ?? '선생님'}
					</Text>
					<Text style={styles.teacherInfo}>
						📞 {teacherLink.profiles?.phone ?? '-'}
					</Text>
					<Text style={styles.teacherInfo}>
						📧 {teacherLink.profiles?.email ?? '-'}
					</Text>

					<Pressable
						style={styles.button}
						onPress={() => router.push('/student/schedule-request')}>
						<Text style={styles.buttonText}>수업 일정 요청하기</Text>
					</Pressable>
				</View>
			) : (
				<View style={styles.card}>
					<Text style={styles.cardTitle}>내 수업 준비</Text>
					<Text style={styles.cardDesc}>
						선생님께 등록 요청을 보내고 수업 정보를 관리해요.
					</Text>

					<Pressable
						style={styles.button}
						onPress={() => router.push('/student/find-teacher')}>
						<Text style={styles.buttonText}>선생님 찾고 등록 요청하기</Text>
					</Pressable>
				</View>
			)}

			{tasks.length > 0 ? (
				<View style={styles.card}>
					<Text style={styles.cardTitle}>🎯 수행 과제</Text>

					{courseName ? (
						<Text style={styles.courseName}>{courseName}</Text>
					) : null}

					<View style={styles.progressBox}>
						<View style={styles.progressHeader}>
							<Text style={styles.progressText}>
								{completedCount} / {totalCount} 완료
							</Text>
							<Text style={styles.progressPercent}>{progressPercent}%</Text>
						</View>

						<View style={styles.progressTrack}>
							<View
								style={[styles.progressFill, { width: `${progressPercent}%` }]}
							/>
						</View>
					</View>

					<FlatList
						data={tasks}
						keyExtractor={(item) => item.id}
						scrollEnabled={false}
						renderItem={({ item }) => {
							const isDone = item.status === 'done';
							const isPending = item.status === 'pending_approval';

							return (
								<View style={styles.taskItem}>
									<Text style={styles.taskCheck}>
										{isDone ? '✅' : isPending ? '⏳' : '⬜'}
									</Text>

									<View style={styles.taskContent}>
										<Text style={styles.taskTitle}>
											{item.course_tasks?.title ?? '과제'}
										</Text>

										{item.course_tasks?.target_value ? (
											<Text style={styles.taskMeta}>
												기준: {item.course_tasks.target_value}
											</Text>
										) : null}

										{item.course_tasks?.description ? (
											<Text style={styles.taskDesc}>
												{item.course_tasks.description}
											</Text>
										) : null}

										{item.status === 'todo' ? (
											<Pressable
												style={[
													styles.taskRequestButton,
													requestingTaskId === item.id && styles.disabledButton,
												]}
												onPress={() => requestTaskApproval(item.id)}
												disabled={requestingTaskId === item.id}>
												<Text style={styles.taskRequestText}>
													{requestingTaskId === item.id
														? '요청 중...'
														: '완료 승인 요청'}
												</Text>
											</Pressable>
										) : null}

										{item.status === 'pending_approval' ? (
											<Text style={styles.pendingTaskText}>
												선생님 확인 중이에요
											</Text>
										) : null}

										{item.status === 'done' ? (
											<Text style={styles.doneTaskText}>승인 완료</Text>
										) : null}
									</View>
								</View>
							);
						}}
					/>
				</View>
			) : (
				<View style={styles.emptyTaskCard}>
					<Text style={styles.emptyEmoji}>🌊</Text>
					<Text style={styles.emptyTaskTitle}>
						아직 배정된 수행 과제가 없어요.
					</Text>
					<Text style={styles.emptyTaskText}>
						선생님이 등록 요청을 승인하면 신청 과정에 맞는 과제가 자동으로
						배정돼요.
					</Text>
				</View>
			)}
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
		paddingTop: 76,
		paddingBottom: 40,
	},
	loadingText: {
		marginTop: 12,
		color: '#5C7C89',
		fontWeight: '700',
	},
	settingsButton: {
		position: 'absolute',
		top: 56,
		right: 20,
		backgroundColor: '#FFFFFF',
		paddingHorizontal: 14,
		paddingVertical: 9,
		borderRadius: 14,
		zIndex: 10,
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
	desc: {
		marginTop: 8,
		marginBottom: 20,
		fontSize: 15,
		color: '#5C7C89',
		textAlign: 'center',
		lineHeight: 22,
	},
	pendingBanner: {
		backgroundColor: '#FFF7D6',
		borderWidth: 1,
		borderColor: '#FFE59A',
		borderRadius: 20,
		padding: 16,
		marginBottom: 16,
		flexDirection: 'row',
		gap: 10,
	},
	pendingEmoji: {
		fontSize: 24,
	},
	pendingContent: {
		flex: 1,
	},
	pendingTitle: {
		color: '#8A6A00',
		fontSize: 15,
		fontWeight: '900',
		marginBottom: 4,
	},
	pendingText: {
		color: '#8A6A00',
		fontSize: 14,
		fontWeight: '800',
		lineHeight: 20,
	},
	pendingSubText: {
		marginTop: 4,
		color: '#9A7A0A',
		fontSize: 12,
		fontWeight: '700',
	},
	card: {
		backgroundColor: '#FFFFFF',
		borderRadius: 26,
		padding: 20,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	cardTitle: {
		fontSize: 20,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 8,
	},
	cardDesc: {
		fontSize: 14,
		color: '#6B8B97',
		lineHeight: 21,
		marginBottom: 16,
	},
	teacherName: {
		fontSize: 18,
		fontWeight: '900',
		color: '#31515C',
		marginBottom: 8,
	},
	teacherInfo: {
		fontSize: 14,
		color: '#526F7A',
		fontWeight: '700',
		marginBottom: 5,
	},
	button: {
		height: 54,
		borderRadius: 18,
		backgroundColor: '#34B6D8',
		alignItems: 'center',
		justifyContent: 'center',
		marginTop: 16,
	},
	buttonText: {
		color: '#FFFFFF',
		fontSize: 16,
		fontWeight: '900',
	},
	courseName: {
		fontSize: 15,
		fontWeight: '900',
		color: '#1F8FB0',
		marginBottom: 12,
	},
	progressBox: {
		backgroundColor: '#F1FBFF',
		borderRadius: 18,
		padding: 14,
		marginBottom: 14,
	},
	progressHeader: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		marginBottom: 10,
	},
	progressText: {
		fontSize: 14,
		fontWeight: '900',
		color: '#31515C',
	},
	progressPercent: {
		fontSize: 14,
		fontWeight: '900',
		color: '#34B6D8',
	},
	progressTrack: {
		height: 10,
		borderRadius: 999,
		backgroundColor: '#D8F1F8',
		overflow: 'hidden',
	},
	progressFill: {
		height: '100%',
		borderRadius: 999,
		backgroundColor: '#34B6D8',
	},
	taskItem: {
		flexDirection: 'row',
		gap: 10,
		paddingVertical: 12,
		borderBottomWidth: 1,
		borderBottomColor: '#EFF7FA',
	},
	taskCheck: {
		fontSize: 20,
		marginTop: 1,
	},
	taskContent: {
		flex: 1,
	},
	taskTitle: {
		fontSize: 15,
		fontWeight: '900',
		color: '#31515C',
	},
	taskMeta: {
		marginTop: 4,
		fontSize: 13,
		color: '#1F8FB0',
		fontWeight: '800',
	},
	taskDesc: {
		marginTop: 4,
		fontSize: 13,
		color: '#6B8B97',
		lineHeight: 19,
	},
	taskRequestButton: {
		alignSelf: 'flex-start',
		marginTop: 10,
		backgroundColor: '#34B6D8',
		paddingHorizontal: 12,
		paddingVertical: 8,
		borderRadius: 12,
	},
	taskRequestText: {
		color: '#FFFFFF',
		fontSize: 13,
		fontWeight: '900',
	},
	pendingTaskText: {
		alignSelf: 'flex-start',
		marginTop: 10,
		backgroundColor: '#FFF7D6',
		color: '#8A6A00',
		paddingHorizontal: 12,
		paddingVertical: 8,
		borderRadius: 12,
		fontSize: 13,
		fontWeight: '900',
	},
	doneTaskText: {
		alignSelf: 'flex-start',
		marginTop: 10,
		backgroundColor: '#E8F8EF',
		color: '#208A55',
		paddingHorizontal: 12,
		paddingVertical: 8,
		borderRadius: 12,
		fontSize: 13,
		fontWeight: '900',
	},
	disabledButton: {
		opacity: 0.6,
	},
	emptyTaskCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 24,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: '#D8F1F8',
	},
	emptyEmoji: {
		fontSize: 42,
		marginBottom: 8,
	},
	emptyTaskTitle: {
		fontSize: 16,
		fontWeight: '900',
		color: '#31515C',
		marginBottom: 6,
	},
	emptyTaskText: {
		fontSize: 13,
		color: '#7A9AA7',
		fontWeight: '700',
		textAlign: 'center',
		lineHeight: 20,
	},
});
