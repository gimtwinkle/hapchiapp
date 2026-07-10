import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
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

type TaskApprovalItem = {
	id: string;
	student_id: string;
	status: string;
	approval_requested_at: string | null;
	profiles: {
		name: string | null;
	} | null;
	courses: {
		name: string | null;
		code: string | null;
	} | null;
	course_tasks: {
		title: string | null;
		target_value: string | null;
	} | null;
};

type GroupedRequest = {
	studentId: string;
	studentName: string;
	courseName: string;
	items: TaskApprovalItem[];
};

export default function TeacherTaskRequestsPage() {
	const [loading, setLoading] = useState(true);
	const [requests, setRequests] = useState<TaskApprovalItem[]>([]);
	const [processingStudentId, setProcessingStudentId] = useState<string | null>(
		null,
	);

	useEffect(() => {
		loadTaskRequests();
	}, []);

	const groupedRequests = useMemo<GroupedRequest[]>(() => {
		const map = new Map<string, GroupedRequest>();

		requests.forEach((item) => {
			const key = item.student_id;
			const current = map.get(key);

			if (current) {
				current.items.push(item);
				return;
			}

			map.set(key, {
				studentId: item.student_id,
				studentName: item.profiles?.name ?? '이름 없는 학생',
				courseName: item.courses?.name ?? '-',
				items: [item],
			});
		});

		return Array.from(map.values());
	}, [requests]);

	const loadTaskRequests = async () => {
		setLoading(true);

		const {
			data: { user },
		} = await supabase.auth.getUser();

		if (!user) {
			router.replace('/auth/login');
			return;
		}

		const { data, error } = await supabase
			.from('student_tasks')
			.select(
				`
				id,
				student_id,
				status,
				approval_requested_at,
				profiles:student_id (
					name
				),
				courses:course_id (
					name,
					code
				),
				course_tasks:course_task_id (
					title,
					target_value
				)
			`,
			)
			.eq('teacher_id', user.id)
			.eq('status', 'pending_approval')
			.order('approval_requested_at', { ascending: false });

		console.log('TASK APPROVAL REQUESTS:', data);
		console.log('TASK APPROVAL ERROR:', JSON.stringify(error));

		if (error) {
			Alert.alert('조회 실패', error.message);
			setLoading(false);
			return;
		}

		setRequests((data ?? []) as TaskApprovalItem[]);
		setLoading(false);
	};

	const approveStudentTasks = async (group: GroupedRequest) => {
		if (processingStudentId) return;

		setProcessingStudentId(group.studentId);

		const taskIds = group.items.map((item) => item.id);

		const { error } = await supabase
			.from('student_tasks')
			.update({
				status: 'done',
				checked_at: new Date().toISOString(),
				approved_at: new Date().toISOString(),
			})
			.in('id', taskIds);

		setProcessingStudentId(null);

		if (error) {
			Alert.alert('승인 실패', error.message);
			return;
		}

		setRequests((prev) => prev.filter((item) => !taskIds.includes(item.id)));

		Alert.alert(
			'승인 완료',
			`${group.studentName}님의 요청 과제를 완료 처리했어요.`,
		);
	};

	const rejectStudentTasks = async (group: GroupedRequest) => {
		if (processingStudentId) return;

		setProcessingStudentId(group.studentId);

		const taskIds = group.items.map((item) => item.id);

		const { error } = await supabase
			.from('student_tasks')
			.update({
				status: 'todo',
				approval_requested_at: null,
			})
			.in('id', taskIds);

		setProcessingStudentId(null);

		if (error) {
			Alert.alert('반려 실패', error.message);
			return;
		}

		setRequests((prev) => prev.filter((item) => !taskIds.includes(item.id)));

		Alert.alert(
			'반려 완료',
			`${group.studentName}님의 과제를 다시 요청 가능 상태로 돌렸어요.`,
		);
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator color="#34B6D8" />
				<Text style={styles.loadingText}>과제 승인 요청을 확인 중...</Text>
			</View>
		);
	}

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<Pressable style={styles.backButton} onPress={() => router.back()}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>✅</Text>
			<Text style={styles.title}>과제 승인 요청</Text>
			<Text style={styles.desc}>학생별로 요청된 과제를 한 번에 승인해요.</Text>

			<View style={styles.summaryCard}>
				<Text style={styles.summaryLabel}>확인 대기</Text>
				<Text style={styles.summaryText}>
					<Text style={styles.summaryNumber}>{groupedRequests.length}</Text>
					명의 학생이 승인 요청을 보냈어요
				</Text>
			</View>

			<FlatList
				data={groupedRequests}
				keyExtractor={(item) => item.studentId}
				scrollEnabled={false}
				contentContainerStyle={styles.list}
				ListEmptyComponent={
					<View style={styles.emptyBox}>
						<Text style={styles.emptyEmoji}>🌊</Text>
						<Text style={styles.emptyText}>
							대기 중인 과제 승인 요청이 없어요.
						</Text>
					</View>
				}
				renderItem={({ item }) => {
					const isProcessing = processingStudentId === item.studentId;

					return (
						<View style={styles.requestCard}>
							<View style={styles.headerRow}>
								<View>
									<Text style={styles.studentName}>{item.studentName}</Text>
									<Text style={styles.courseName}>🤿 {item.courseName}</Text>
								</View>

								<View style={styles.countBadge}>
									<Text style={styles.countText}>{item.items.length}개</Text>
								</View>
							</View>

							<View style={styles.taskList}>
								{item.items.map((task) => (
									<View key={task.id} style={styles.taskRow}>
										<Text style={styles.taskDot}>•</Text>
										<Text style={styles.taskText}>
											{task.course_tasks?.title ?? '과제'}
											{task.course_tasks?.target_value
												? ` · ${task.course_tasks.target_value}`
												: ''}
										</Text>
									</View>
								))}
							</View>

							<View style={styles.actionRow}>
								<Pressable
									style={[styles.actionButton, styles.rejectButton]}
									onPress={() => rejectStudentTasks(item)}
									disabled={isProcessing}>
									<Text style={styles.rejectText}>전체 반려</Text>
								</Pressable>

								<Pressable
									style={[styles.actionButton, styles.approveButton]}
									onPress={() => approveStudentTasks(item)}
									disabled={isProcessing}>
									<Text style={styles.approveText}>
										{isProcessing ? '처리 중...' : '전체 승인'}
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
	list: {
		paddingBottom: 30,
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
	headerRow: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'flex-start',
		marginBottom: 12,
	},
	studentName: {
		fontSize: 19,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 5,
	},
	courseName: {
		fontSize: 14,
		fontWeight: '900',
		color: '#1F8FB0',
	},
	countBadge: {
		backgroundColor: '#F1FBFF',
		borderWidth: 1,
		borderColor: '#CDEFF8',
		borderRadius: 14,
		paddingHorizontal: 10,
		paddingVertical: 6,
	},
	countText: {
		color: '#1F8FB0',
		fontSize: 13,
		fontWeight: '900',
	},
	taskList: {
		backgroundColor: '#F8FDFF',
		borderRadius: 16,
		padding: 12,
		gap: 7,
	},
	taskRow: {
		flexDirection: 'row',
		gap: 6,
	},
	taskDot: {
		color: '#34B6D8',
		fontWeight: '900',
	},
	taskText: {
		flex: 1,
		fontSize: 14,
		color: '#526F7A',
		fontWeight: '700',
		lineHeight: 20,
	},
	actionRow: {
		flexDirection: 'row',
		gap: 10,
		marginTop: 16,
	},
	actionButton: {
		flex: 1,
		height: 48,
		borderRadius: 16,
		alignItems: 'center',
		justifyContent: 'center',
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
		fontSize: 15,
		fontWeight: '900',
	},
});
