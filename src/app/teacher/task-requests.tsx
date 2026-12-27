import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { goBack } from '@/lib/navigation';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
	ActivityIndicator,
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
	student_name: string | null;
	course_name: string;
	title: string;
	target_value: string | null;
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
				studentName: item.student_name ?? '이름 없는 학생',
				courseName: item.course_name,
				items: [item],
			});
		});

		return Array.from(map.values());
	}, [requests]);

	const loadTaskRequests = async () => {
		setLoading(true);

		try {
			setRequests(await api<TaskApprovalItem[]>('/teacher/task-requests'));
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			Alert.alert('조회 실패', messageOf(error));
		}

		setLoading(false);
	};

	const approveStudentTasks = async (group: GroupedRequest) => {
		if (processingStudentId) return;

		setProcessingStudentId(group.studentId);

		const taskIds = group.items.map((item) => item.id);

		try {
			await api('/teacher/task-requests', {
				body: { ids: taskIds, approve: true },
			});
		} catch (error) {
			Alert.alert('승인 실패', messageOf(error));
			return;
		} finally {
			setProcessingStudentId(null);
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

		try {
			await api('/teacher/task-requests', {
				body: { ids: taskIds, approve: false },
			});
		} catch (error) {
			Alert.alert('반려 실패', messageOf(error));
			return;
		} finally {
			setProcessingStudentId(null);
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
				<ActivityIndicator color={P.teal} />
				<Text style={styles.loadingText}>과제 승인 요청을 확인 중...</Text>
			</View>
		);
	}

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<Pressable style={styles.backButton} onPress={() => goBack('/teacher')}>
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
											{task.title}
											{task.target_value
												? ` · ${task.target_value}`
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
		backgroundColor: P.mist,
		alignItems: 'center',
		justifyContent: 'center',
	},
	container: {
		flex: 1,
		backgroundColor: P.mist,
	},
	content: {
		padding: 24,
		paddingTop: 64,
		paddingBottom: 40,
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
		marginBottom: 18,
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
		marginBottom: 20,
		fontSize: 15,
		color: P.muted,
		textAlign: 'center',
		lineHeight: 22,
	},
	summaryCard: {
		backgroundColor: P.tint,
		borderRadius: 20,
		padding: 18,
		marginBottom: 18,
		borderWidth: 1,
		borderColor: P.line,
	},
	summaryLabel: {
		fontSize: 13,
		fontWeight: '600',
		color: P.muted,
		marginBottom: 6,
	},
	summaryText: {
		fontSize: 16,
		fontWeight: '600',
		color: P.ink,
	},
	summaryNumber: {
		fontSize: 24,
		fontWeight: '700',
		color: P.teal,
	},
	list: {
		paddingBottom: 30,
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
	requestCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		padding: 18,
		marginBottom: 14,
		borderWidth: 1,
		borderColor: P.line,
	},
	headerRow: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'flex-start',
		marginBottom: 12,
	},
	studentName: {
		fontSize: 19,
		fontWeight: '700',
		color: P.ink,
		marginBottom: 5,
	},
	courseName: {
		fontSize: 14,
		fontWeight: '700',
		color: P.teal,
	},
	countBadge: {
		backgroundColor: P.mist,
		borderWidth: 1,
		borderColor: P.line,
		borderRadius: 12,
		paddingHorizontal: 10,
		paddingVertical: 6,
	},
	countText: {
		color: P.teal,
		fontSize: 13,
		fontWeight: '700',
	},
	taskList: {
		backgroundColor: P.mist,
		borderRadius: 12,
		padding: 12,
		gap: 7,
	},
	taskRow: {
		flexDirection: 'row',
		gap: 6,
	},
	taskDot: {
		color: P.teal,
		fontWeight: '700',
	},
	taskText: {
		flex: 1,
		fontSize: 14,
		color: P.muted,
		fontWeight: '500',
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
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
	},
	rejectButton: {
		backgroundColor: '#FFE7E7',
	},
	approveButton: {
		backgroundColor: P.teal,
	},
	rejectText: {
		color: '#D94343',
		fontSize: 15,
		fontWeight: '700',
	},
	approveText: {
		color: '#FFFFFF',
		fontSize: 15,
		fontWeight: '700',
	},
});
