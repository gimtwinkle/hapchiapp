import { sendPushNotificationAsync } from '@/lib/pushNotifications';
import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
	ActivityIndicator,
	Alert,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from 'react-native';

type TeacherProfile = {
	name: string | null;
};

type TeacherLinkRow = {
	id: string;
	teacher_id: string;
	created_at: string;
	profiles: TeacherProfile | TeacherProfile[] | null;
};

type Pool = {
	id: string;
	area: string;
	city: string | null;
	name: string;
	max_depth: number | null;
};

type TeacherPoolRow = {
	id: string;
	teacher_id: string;
	pool_id: string;
	is_main: boolean;
	can_freediving: boolean;
	can_mermaid: boolean;
	can_scuba: boolean;
	pools: Pool | Pool[] | null;
};

type TeacherPool = {
	id: string;
	teacher_id: string;
	pool_id: string;
	is_main: boolean;
	can_freediving: boolean;
	can_mermaid: boolean;
	can_scuba: boolean;
	pool: Pool;
};

type PoolSession = {
	id: string;
	pool_id: string;
	session_number: number;
	session_name: string;
	start_time: string | null;
	end_time: string | null;
	day_type: 'all' | 'weekday' | 'weekend' | 'holiday';
	is_active: boolean;
	note: string | null;
};

type LessonType = 'freediving' | 'mermaid' | 'scuba';

type CreatedScheduleRequest = {
	id: string;
};

const LESSON_OPTIONS: {
	value: LessonType;
	label: string;
	emoji: string;
}[] = [
	{
		value: 'freediving',
		label: '프리다이빙',
		emoji: '🤿',
	},
	{
		value: 'mermaid',
		label: '머메이드',
		emoji: '🧜‍♀️',
	},
	{
		value: 'scuba',
		label: '스쿠버',
		emoji: '🫧',
	},
];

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
		return '-';
	}

	return value.slice(0, 5);
}

function isValidDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
		return false;
	}

	const [year, month, day] = value.split('-').map(Number);
	const date = new Date(year, month - 1, day);

	return (
		date.getFullYear() === year &&
		date.getMonth() === month - 1 &&
		date.getDate() === day
	);
}

export default function StudentScheduleRequestPage() {
	const [loading, setLoading] = useState(true);
	const [sessionLoading, setSessionLoading] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	const [pageError, setPageError] = useState<string | null>(null);
	const [sessionError, setSessionError] = useState<string | null>(null);

	const [studentName, setStudentName] = useState('학생');
	const [teacherId, setTeacherId] = useState('');
	const [teacherName, setTeacherName] = useState('선생님');

	const [teacherPools, setTeacherPools] = useState<TeacherPool[]>([]);
	const [poolSessions, setPoolSessions] = useState<PoolSession[]>([]);

	const [selectedPoolId, setSelectedPoolId] = useState('');
	const [selectedSessionId, setSelectedSessionId] = useState('');
	const [selectedLessonType, setSelectedLessonType] =
		useState<LessonType>('freediving');

	const [lessonDate, setLessonDate] = useState('');
	const [memo, setMemo] = useState('');

	useEffect(() => {
		void loadScheduleRequestPage();
	}, []);

	useEffect(() => {
		if (!selectedPoolId) {
			setPoolSessions([]);
			setSelectedSessionId('');
			setSessionError(null);
			return;
		}

		void loadPoolSessions(selectedPoolId);
	}, [selectedPoolId]);

	const handleBack = () => {
		if (router.canGoBack()) {
			router.back();
			return;
		}

		router.replace('/student');
	};

	const getCurrentUser = async () => {
		const {
			data: { user },
			error,
		} = await supabase.auth.getUser();

		if (error) {
			console.log('GET CURRENT USER ERROR:', error);
		}

		return user;
	};

	const loadStudentName = async (studentId: string): Promise<string> => {
		const { data, error } = await supabase
			.from('profiles')
			.select('name')
			.eq('id', studentId)
			.maybeSingle();

		console.log('SCHEDULE STUDENT PROFILE:', data);
		console.log('SCHEDULE STUDENT PROFILE ERROR:', JSON.stringify(error));

		if (error) {
			return '학생';
		}

		return data?.name ?? '학생';
	};

	const loadTeacherLink = async (
		studentId: string,
	): Promise<{
		teacherId: string;
		teacherName: string;
	} | null> => {
		const { data, error } = await supabase
			.from('teacher_students')
			.select(
				`
				id,
				teacher_id,
				created_at,
				profiles:teacher_id (
					name
				)
			`,
			)
			.eq('student_id', studentId)
			.order('created_at', { ascending: false })
			.limit(1)
			.maybeSingle();

		console.log('SCHEDULE TEACHER LINK DATA:', data);
		console.log('SCHEDULE TEACHER LINK ERROR:', JSON.stringify(error));

		if (error) {
			throw new Error(error.message);
		}

		if (!data?.teacher_id) {
			return null;
		}

		const teacherLink = data as TeacherLinkRow;
		const teacherProfile = normalizeRelation(teacherLink.profiles);

		return {
			teacherId: teacherLink.teacher_id,
			teacherName: teacherProfile?.name ?? '선생님',
		};
	};

	const loadTeacherPools = async (
		targetTeacherId: string,
	): Promise<TeacherPool[]> => {
		const { data, error } = await supabase
			.from('teacher_pools')
			.select(
				`
				id,
				teacher_id,
				pool_id,
				is_main,
				can_freediving,
				can_mermaid,
				can_scuba,
				pools:pool_id (
					id,
					area,
					city,
					name,
					max_depth
				)
			`,
			)
			.eq('teacher_id', targetTeacherId)
			.order('is_main', { ascending: false });

		console.log('SCHEDULE TARGET TEACHER ID:', targetTeacherId);
		console.log('SCHEDULE TEACHER POOLS DATA:', data);
		console.log('SCHEDULE TEACHER POOLS ERROR:', JSON.stringify(error));

		if (error) {
			throw new Error(error.message);
		}

		return ((data ?? []) as TeacherPoolRow[])
			.map((item): TeacherPool | null => {
				const pool = normalizeRelation(item.pools);

				if (!pool) {
					return null;
				}

				return {
					id: item.id,
					teacher_id: item.teacher_id,
					pool_id: item.pool_id,
					is_main: item.is_main,
					can_freediving: item.can_freediving,
					can_mermaid: item.can_mermaid,
					can_scuba: item.can_scuba,
					pool,
				};
			})
			.filter((item): item is TeacherPool => item !== null);
	};

	const loadScheduleRequestPage = async () => {
		try {
			setLoading(true);
			setPageError(null);

			setStudentName('학생');
			setTeacherId('');
			setTeacherName('선생님');
			setTeacherPools([]);
			setPoolSessions([]);
			setSelectedPoolId('');
			setSelectedSessionId('');

			const user = await getCurrentUser();

			if (!user) {
				router.replace('/auth/login');
				return;
			}

			const [resolvedStudentName, teacherLink] = await Promise.all([
				loadStudentName(user.id),
				loadTeacherLink(user.id),
			]);

			setStudentName(resolvedStudentName);

			if (!teacherLink) {
				setPageError('현재 학생에게 등록된 선생님을 찾지 못했어요.');
				return;
			}

			setTeacherId(teacherLink.teacherId);
			setTeacherName(teacherLink.teacherName);

			const normalizedPools = await loadTeacherPools(teacherLink.teacherId);

			setTeacherPools(normalizedPools);

			const defaultPool =
				normalizedPools.find((item) => item.is_main) ?? normalizedPools[0];

			if (!defaultPool) {
				return;
			}

			setSelectedPoolId(defaultPool.pool_id);

			if (defaultPool.can_freediving) {
				setSelectedLessonType('freediving');
			} else if (defaultPool.can_mermaid) {
				setSelectedLessonType('mermaid');
			} else if (defaultPool.can_scuba) {
				setSelectedLessonType('scuba');
			}
		} catch (error) {
			console.log('LOAD SCHEDULE REQUEST PAGE ERROR:', error);

			setPageError(
				error instanceof Error
					? error.message
					: '일정 요청 정보를 불러오지 못했어요.',
			);
		} finally {
			setLoading(false);
		}
	};

	const loadPoolSessions = async (poolId: string) => {
		try {
			setSessionLoading(true);
			setSessionError(null);
			setPoolSessions([]);
			setSelectedSessionId('');

			const { data, error } = await supabase
				.from('pool_sessions')
				.select(
					`
					id,
					pool_id,
					session_number,
					session_name,
					start_time,
					end_time,
					day_type,
					is_active,
					note
				`,
				)
				.eq('pool_id', poolId)
				.eq('is_active', true)
				.order('session_number', {
					ascending: true,
				});

			console.log('SELECTED POOL ID:', poolId);
			console.log('POOL SESSIONS DATA:', data);
			console.log('POOL SESSIONS ERROR:', JSON.stringify(error));

			if (error) {
				setSessionError(error.message);
				return;
			}

			const sessions = (data ?? []) as PoolSession[];

			setPoolSessions(sessions);

			if (sessions.length === 1) {
				setSelectedSessionId(sessions[0].id);
			}
		} catch (error) {
			console.log('LOAD POOL SESSIONS ERROR:', error);

			setSessionError(
				error instanceof Error
					? error.message
					: '풀장 이용 시간을 불러오지 못했어요.',
			);
		} finally {
			setSessionLoading(false);
		}
	};

	const selectedTeacherPool = useMemo(() => {
		return teacherPools.find((item) => item.pool_id === selectedPoolId);
	}, [teacherPools, selectedPoolId]);

	const selectedSession = useMemo(() => {
		return poolSessions.find((item) => item.id === selectedSessionId);
	}, [poolSessions, selectedSessionId]);

	const availableLessonOptions = useMemo(() => {
		if (!selectedTeacherPool) {
			return [];
		}

		return LESSON_OPTIONS.filter((option) => {
			switch (option.value) {
				case 'freediving':
					return selectedTeacherPool.can_freediving;

				case 'mermaid':
					return selectedTeacherPool.can_mermaid;

				case 'scuba':
					return selectedTeacherPool.can_scuba;

				default:
					return false;
			}
		});
	}, [selectedTeacherPool]);

	useEffect(() => {
		if (availableLessonOptions.length === 0) {
			return;
		}

		const currentTypeIsAvailable = availableLessonOptions.some(
			(option) => option.value === selectedLessonType,
		);

		if (!currentTypeIsAvailable) {
			setSelectedLessonType(availableLessonOptions[0].value);
		}
	}, [availableLessonOptions, selectedLessonType]);

	const handleSelectPool = (poolId: string) => {
		if (poolId === selectedPoolId) {
			return;
		}

		setSelectedPoolId(poolId);
		setSelectedSessionId('');
	};

	const sendScheduleRequestPushToTeacher = async ({
		requestId,
		poolName,
		requestedDate,
		sessionText,
	}: {
		requestId: string;
		poolName: string;
		requestedDate: string;
		sessionText: string;
	}): Promise<boolean> => {
		try {
			if (!teacherId) {
				console.log('SCHEDULE PUSH SKIPPED: teacherId 없음');
				return false;
			}

			const { data: teacherProfile, error } = await supabase
				.from('profiles')
				.select('push_token')
				.eq('id', teacherId)
				.maybeSingle();

			console.log('SCHEDULE PUSH TEACHER PROFILE:', teacherProfile);
			console.log(
				'SCHEDULE PUSH TEACHER PROFILE ERROR:',
				JSON.stringify(error),
			);

			if (error) {
				console.log('SCHEDULE PUSH TOKEN 조회 실패:', error.message);
				return false;
			}

			if (!teacherProfile?.push_token) {
				console.log('SCHEDULE PUSH SKIPPED: 선생님 push_token 없음');
				return false;
			}

			const pushResult = await sendPushNotificationAsync({
				to: teacherProfile.push_token,
				title: '새로운 일정 요청이 왔어요 📅',
				body: `${studentName}님이 ${requestedDate} ${sessionText} · ${poolName} 일정을 요청했어요.`,
				data: {
					type: 'schedule_request_created',
					requestId,
					teacherId,
					poolId: selectedPoolId,
					requestedDate,
				},
			});

			console.log('SCHEDULE REQUEST PUSH RESULT:', pushResult);

			return true;
		} catch (error) {
			console.log('SEND SCHEDULE REQUEST PUSH ERROR:', error);

			return false;
		}
	};

	const submitScheduleRequest = async () => {
		if (submitting) {
			return;
		}

		if (!teacherId) {
			Alert.alert('선생님 정보 없음', '등록된 선생님 정보를 찾지 못했어요.');
			return;
		}

		if (!selectedPoolId) {
			Alert.alert('풀장 선택', '수업받을 풀장을 선택해 주세요.');
			return;
		}

		if (availableLessonOptions.length === 0) {
			Alert.alert(
				'수업 종류 없음',
				'선택한 풀장에서 가능한 수업 종류가 없어요.',
			);
			return;
		}

		const trimmedDate = lessonDate.trim();

		if (!trimmedDate) {
			Alert.alert('날짜 입력', '희망 날짜를 입력해 주세요.');
			return;
		}

		if (!isValidDate(trimmedDate)) {
			Alert.alert('날짜 확인', '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.');
			return;
		}

		if (poolSessions.length > 0 && !selectedSession) {
			Alert.alert('이용 시간 선택', '희망하는 이용 부수를 선택해 주세요.');
			return;
		}

		try {
			setSubmitting(true);

			const user = await getCurrentUser();

			if (!user) {
				router.replace('/auth/login');
				return;
			}

			const { data, error } = await supabase
				.from('schedule_requests')
				.insert({
					student_id: user.id,
					teacher_id: teacherId,
					pool_id: selectedPoolId,
					lesson_type: selectedLessonType,
					requested_date: trimmedDate,
					requested_session_id: selectedSession?.id ?? null,
					requested_session: selectedSession?.session_name ?? '시간 협의',
					requested_start_time: selectedSession?.start_time ?? null,
					requested_end_time: selectedSession?.end_time ?? null,
					memo: memo.trim() || null,
					status: 'pending',
				})
				.select('id')
				.single();

			console.log('SCHEDULE REQUEST DATA:', data);
			console.log('SCHEDULE REQUEST ERROR:', JSON.stringify(error, null, 2));

			if (error) {
				Alert.alert(
					'일정 요청 실패',
					`${error.message}\n\n오류 코드: ${error.code ?? '-'}`,
				);
				return;
			}

			const createdRequest = data as CreatedScheduleRequest | null;

			if (!createdRequest?.id) {
				Alert.alert(
					'일정 요청 실패',
					'생성된 일정 요청 정보를 확인하지 못했어요.',
				);
				return;
			}

			const poolName = selectedTeacherPool?.pool.name ?? '선택한 풀장';

			const sessionText = selectedSession
				? `${selectedSession.session_name} ${formatTime(
						selectedSession.start_time,
					)}~${formatTime(selectedSession.end_time)}`
				: '시간 협의';

			const pushSent = await sendScheduleRequestPushToTeacher({
				requestId: createdRequest.id,
				poolName,
				requestedDate: trimmedDate,
				sessionText,
			});

			Alert.alert(
				'일정 요청이 완료되었어요 📅',
				pushSent
					? `${teacherName} 선생님께 앱 푸시를 발송했어요.\n\n선생님이 일정 요청을 확인하고 승인할 때까지 기다려 주세요.\n\n승인 또는 거절 결과도 앱 알림으로 안내해 드릴게요.`
					: `${teacherName} 선생님께 일정 요청이 정상적으로 등록되었어요.\n\n현재 앱 푸시는 발송하지 못했지만, 선생님 홈의 일정 요청 목록에서 확인할 수 있어요.\n\n선생님이 요청을 확인할 때까지 기다려 주세요.`,
				[
					{
						text: '확인',
						onPress: () => {
							router.replace('/student');
						},
					},
				],
			);
		} catch (error) {
			console.log('SUBMIT SCHEDULE REQUEST ERROR:', error);

			Alert.alert(
				'일정 요청 실패',
				error instanceof Error ? error.message : '일정 요청을 보내지 못했어요.',
			);
		} finally {
			setSubmitting(false);
		}
	};

	const submitDisabled =
		submitting ||
		!teacherId ||
		!selectedPoolId ||
		!lessonDate.trim() ||
		availableLessonOptions.length === 0 ||
		(poolSessions.length > 0 && !selectedSessionId);

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color="#34B6D8" />

				<Text style={styles.loadingText}>일정 요청 정보를 불러오는 중...</Text>
			</View>
		);
	}

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			keyboardShouldPersistTaps="handled">
			<Pressable style={styles.backButton} onPress={handleBack}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text style={styles.emoji}>📅</Text>
			<Text style={styles.title}>일정 요청</Text>

			<Text style={styles.description}>
				{teacherName}에게 원하는 풀장과 이용 시간을 요청해 주세요.
			</Text>

			{pageError ? (
				<View style={styles.errorCard}>
					<Text style={styles.emptyEmoji}>⚠️</Text>

					<Text style={styles.errorTitle}>정보를 불러오지 못했어요</Text>

					<Text style={styles.errorDescription}>{pageError}</Text>

					<Pressable
						style={styles.retryButton}
						onPress={() => void loadScheduleRequestPage()}>
						<Text style={styles.retryButtonText}>다시 불러오기</Text>
					</Pressable>
				</View>
			) : teacherPools.length === 0 ? (
				<View style={styles.emptyCard}>
					<Text style={styles.emptyEmoji}>🏊‍♀️</Text>

					<Text style={styles.emptyTitle}>등록된 활동 풀장이 없어요</Text>

					<Text style={styles.emptyDescription}>
						{teacherName}이 등록한 활동 풀장을 찾지 못했어요.
					</Text>

					<Pressable
						style={styles.retryButton}
						onPress={() => void loadScheduleRequestPage()}>
						<Text style={styles.retryButtonText}>다시 불러오기</Text>
					</Pressable>
				</View>
			) : (
				<>
					<View style={styles.teacherCard}>
						<View style={styles.teacherIcon}>
							<Text style={styles.teacherIconText}>👩‍🏫</Text>
						</View>

						<View style={styles.teacherInfo}>
							<Text style={styles.teacherLabel}>일정을 요청할 선생님</Text>

							<Text style={styles.teacherName}>{teacherName}</Text>
						</View>
					</View>

					<View style={styles.section}>
						<Text style={styles.sectionTitle}>1. 수업 풀장 선택</Text>

						<Text style={styles.sectionDescription}>
							선생님이 등록한 활동 풀장만 표시돼요.
						</Text>

						{teacherPools.map((item) => {
							const isSelected = selectedPoolId === item.pool_id;

							return (
								<Pressable
									key={item.id}
									style={[
										styles.poolCard,
										isSelected && styles.poolCardSelected,
									]}
									onPress={() => handleSelectPool(item.pool_id)}>
									<View
										style={[
											styles.radioOuter,
											isSelected && styles.radioOuterSelected,
										]}>
										{isSelected ? <View style={styles.radioInner} /> : null}
									</View>

									<View style={styles.poolInfo}>
										<View style={styles.poolTitleRow}>
											<Text style={styles.poolName}>{item.pool.name}</Text>

											{item.is_main ? (
												<View style={styles.mainBadge}>
													<Text style={styles.mainBadgeText}>대표</Text>
												</View>
											) : null}
										</View>

										<Text style={styles.poolMeta}>
											{item.pool.area}
											{item.pool.city ? ` · ${item.pool.city}` : ''}
											{' · 수심 '}
											{item.pool.max_depth ? `${item.pool.max_depth}m` : '-'}
										</Text>
									</View>
								</Pressable>
							);
						})}
					</View>

					<View style={styles.section}>
						<Text style={styles.sectionTitle}>2. 희망 이용 시간</Text>

						<Text style={styles.sectionDescription}>
							선택한 풀장의 이용 부수를 선택해 주세요.
						</Text>

						{sessionLoading ? (
							<View style={styles.loadingCard}>
								<ActivityIndicator size="small" color="#34B6D8" />

								<Text style={styles.loadingCardText}>
									이용 시간을 불러오는 중...
								</Text>
							</View>
						) : sessionError ? (
							<View style={styles.sessionErrorCard}>
								<Text style={styles.sessionErrorTitle}>
									이용 시간 조회 실패
								</Text>

								<Text style={styles.sessionErrorText}>{sessionError}</Text>

								<Pressable
									style={styles.smallRetryButton}
									onPress={() => void loadPoolSessions(selectedPoolId)}>
									<Text style={styles.smallRetryButtonText}>다시 불러오기</Text>
								</Pressable>
							</View>
						) : poolSessions.length > 0 ? (
							<View style={styles.sessionList}>
								{poolSessions.map((session) => {
									const isSelected = selectedSessionId === session.id;

									return (
										<Pressable
											key={session.id}
											style={[
												styles.sessionCard,
												isSelected && styles.sessionCardSelected,
											]}
											onPress={() => setSelectedSessionId(session.id)}>
											<View
												style={[
													styles.sessionNameBox,
													isSelected && styles.sessionNameBoxSelected,
												]}>
												<Text
													style={[
														styles.sessionName,
														isSelected && styles.sessionNameSelected,
													]}>
													{session.session_name}
												</Text>
											</View>

											<View style={styles.sessionInfo}>
												<Text
													style={[
														styles.sessionTime,
														isSelected && styles.sessionTimeSelected,
													]}>
													{formatTime(session.start_time)}
													{' ~ '}
													{formatTime(session.end_time)}
												</Text>

												{session.note ? (
													<Text style={styles.sessionNote}>{session.note}</Text>
												) : null}
											</View>

											<View
												style={[
													styles.sessionRadio,
													isSelected && styles.radioOuterSelected,
												]}>
												{isSelected ? <View style={styles.radioInner} /> : null}
											</View>
										</Pressable>
									);
								})}
							</View>
						) : (
							<View style={styles.manualCard}>
								<Text style={styles.manualEmoji}>💬</Text>

								<View style={styles.flex}>
									<Text style={styles.manualTitle}>시간 협의</Text>

									<Text style={styles.manualText}>
										등록된 이용 부수 정보가 없어 선생님과 시간을 협의해요.
									</Text>
								</View>
							</View>
						)}
					</View>

					<View style={styles.section}>
						<Text style={styles.sectionTitle}>3. 수업 종류 선택</Text>

						{availableLessonOptions.length > 0 ? (
							<View style={styles.lessonGrid}>
								{availableLessonOptions.map((option) => {
									const isSelected = selectedLessonType === option.value;

									return (
										<Pressable
											key={option.value}
											style={[
												styles.lessonButton,
												isSelected && styles.lessonButtonSelected,
											]}
											onPress={() => setSelectedLessonType(option.value)}>
											<Text style={styles.lessonEmoji}>{option.emoji}</Text>

											<Text
												style={[
													styles.lessonText,
													isSelected && styles.lessonTextSelected,
												]}>
												{option.label}
											</Text>
										</Pressable>
									);
								})}
							</View>
						) : (
							<View style={styles.noticeCard}>
								<Text style={styles.noticeText}>
									선택한 풀장에서 가능한 수업 종류가 설정되지 않았어요.
								</Text>
							</View>
						)}
					</View>

					<View style={styles.section}>
						<Text style={styles.sectionTitle}>4. 희망 날짜</Text>

						<TextInput
							value={lessonDate}
							onChangeText={setLessonDate}
							placeholder="예: 2026-07-15"
							placeholderTextColor="#9AB3BC"
							style={styles.input}
							autoCapitalize="none"
							autoCorrect={false}
							inputMode="numeric"
						/>

						<Text style={styles.inputHelp}>날짜 형식: YYYY-MM-DD</Text>
					</View>

					<View style={styles.section}>
						<Text style={styles.sectionTitle}>5. 전달할 내용</Text>

						<TextInput
							value={memo}
							onChangeText={setMemo}
							placeholder="선생님께 전달할 요청사항을 적어 주세요."
							placeholderTextColor="#9AB3BC"
							style={[styles.input, styles.memoInput]}
							multiline
							textAlignVertical="top"
							maxLength={500}
						/>

						<Text style={styles.memoCount}>{memo.length}/500</Text>
					</View>

					<Pressable
						style={[
							styles.submitButton,
							submitDisabled && styles.submitButtonDisabled,
						]}
						onPress={() => void submitScheduleRequest()}
						disabled={submitDisabled}>
						{submitting ? (
							<ActivityIndicator color="#FFFFFF" />
						) : (
							<Text style={styles.submitButtonText}>
								선생님께 일정 요청하기
							</Text>
						)}
					</Pressable>
				</>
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
		paddingHorizontal: 24,
		paddingTop: 64,
		paddingBottom: 48,
	},
	flex: {
		flex: 1,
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
		fontSize: 48,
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
		color: '#5C7C89',
		fontWeight: '600',
		textAlign: 'center',
	},
	teacherCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 22,
		padding: 16,
		marginBottom: 24,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		flexDirection: 'row',
		alignItems: 'center',
	},
	teacherIcon: {
		width: 48,
		height: 48,
		borderRadius: 17,
		backgroundColor: '#E8F8FC',
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 12,
	},
	teacherIconText: {
		fontSize: 25,
	},
	teacherInfo: {
		flex: 1,
	},
	teacherLabel: {
		fontSize: 12,
		fontWeight: '800',
		color: '#7B98A2',
	},
	teacherName: {
		marginTop: 3,
		fontSize: 17,
		fontWeight: '900',
		color: '#31515C',
	},
	section: {
		marginBottom: 28,
	},
	sectionTitle: {
		fontSize: 18,
		fontWeight: '900',
		color: '#1F4E5F',
		marginBottom: 7,
	},
	sectionDescription: {
		fontSize: 13,
		fontWeight: '700',
		color: '#7B98A2',
		marginBottom: 12,
	},
	poolCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		padding: 15,
		marginBottom: 10,
		flexDirection: 'row',
		alignItems: 'center',
	},
	poolCardSelected: {
		backgroundColor: '#F7FDFF',
		borderColor: '#34B6D8',
		borderWidth: 2,
	},
	radioOuter: {
		width: 22,
		height: 22,
		borderRadius: 11,
		borderWidth: 2,
		borderColor: '#B5D7E0',
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 12,
	},
	sessionRadio: {
		width: 22,
		height: 22,
		borderRadius: 11,
		borderWidth: 2,
		borderColor: '#B5D7E0',
		alignItems: 'center',
		justifyContent: 'center',
	},
	radioOuterSelected: {
		borderColor: '#34B6D8',
	},
	radioInner: {
		width: 11,
		height: 11,
		borderRadius: 6,
		backgroundColor: '#34B6D8',
	},
	poolInfo: {
		flex: 1,
	},
	poolTitleRow: {
		flexDirection: 'row',
		alignItems: 'center',
		flexWrap: 'wrap',
		gap: 7,
	},
	poolName: {
		fontSize: 15,
		fontWeight: '900',
		color: '#31515C',
		flexShrink: 1,
	},
	poolMeta: {
		marginTop: 5,
		fontSize: 13,
		fontWeight: '700',
		color: '#6B8B97',
	},
	mainBadge: {
		backgroundColor: '#34B6D8',
		borderRadius: 999,
		paddingHorizontal: 8,
		paddingVertical: 4,
	},
	mainBadgeText: {
		color: '#FFFFFF',
		fontSize: 10,
		fontWeight: '900',
	},
	loadingCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 18,
		padding: 20,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
	},
	loadingCardText: {
		marginLeft: 10,
		fontSize: 13,
		fontWeight: '800',
		color: '#6B8B97',
	},
	sessionList: {
		gap: 10,
	},
	sessionCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 20,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		padding: 14,
		flexDirection: 'row',
		alignItems: 'center',
	},
	sessionCardSelected: {
		backgroundColor: '#F4FCFF',
		borderColor: '#34B6D8',
		borderWidth: 2,
	},
	sessionNameBox: {
		minWidth: 58,
		height: 44,
		borderRadius: 14,
		backgroundColor: '#E8F8FC',
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 12,
		paddingHorizontal: 8,
	},
	sessionNameBoxSelected: {
		backgroundColor: '#34B6D8',
	},
	sessionName: {
		fontSize: 14,
		fontWeight: '900',
		color: '#1F8FB0',
	},
	sessionNameSelected: {
		color: '#FFFFFF',
	},
	sessionInfo: {
		flex: 1,
	},
	sessionTime: {
		fontSize: 15,
		fontWeight: '900',
		color: '#31515C',
	},
	sessionTimeSelected: {
		color: '#1F8FB0',
	},
	sessionNote: {
		marginTop: 4,
		fontSize: 12,
		fontWeight: '700',
		color: '#7B98A2',
	},
	sessionErrorCard: {
		backgroundColor: '#FFF4F4',
		borderRadius: 18,
		borderWidth: 1,
		borderColor: '#FFD3D3',
		padding: 16,
	},
	sessionErrorTitle: {
		fontSize: 14,
		fontWeight: '900',
		color: '#C74848',
	},
	sessionErrorText: {
		marginTop: 6,
		fontSize: 12,
		lineHeight: 18,
		fontWeight: '700',
		color: '#A75D5D',
	},
	smallRetryButton: {
		alignSelf: 'flex-start',
		marginTop: 12,
		backgroundColor: '#FFFFFF',
		borderRadius: 12,
		paddingHorizontal: 12,
		paddingVertical: 8,
	},
	smallRetryButtonText: {
		fontSize: 12,
		fontWeight: '900',
		color: '#C74848',
	},
	manualCard: {
		backgroundColor: '#FFF9E9',
		borderRadius: 20,
		borderWidth: 1,
		borderColor: '#FFE5A3',
		padding: 16,
		flexDirection: 'row',
		alignItems: 'center',
	},
	manualEmoji: {
		fontSize: 27,
		marginRight: 12,
	},
	manualTitle: {
		fontSize: 15,
		fontWeight: '900',
		color: '#6F581E',
	},
	manualText: {
		marginTop: 4,
		fontSize: 12,
		lineHeight: 18,
		fontWeight: '700',
		color: '#927835',
	},
	lessonGrid: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 10,
	},
	lessonButton: {
		minWidth: 104,
		backgroundColor: '#FFFFFF',
		borderRadius: 18,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		paddingHorizontal: 15,
		paddingVertical: 14,
		alignItems: 'center',
		justifyContent: 'center',
	},
	lessonButtonSelected: {
		backgroundColor: '#34B6D8',
		borderColor: '#34B6D8',
	},
	lessonEmoji: {
		fontSize: 24,
		marginBottom: 5,
	},
	lessonText: {
		fontSize: 13,
		fontWeight: '900',
		color: '#31515C',
	},
	lessonTextSelected: {
		color: '#FFFFFF',
	},
	noticeCard: {
		backgroundColor: '#FFF9E9',
		borderRadius: 18,
		borderWidth: 1,
		borderColor: '#FFE7A8',
		padding: 16,
	},
	noticeText: {
		fontSize: 13,
		lineHeight: 19,
		fontWeight: '700',
		color: '#806522',
	},
	input: {
		backgroundColor: '#FFFFFF',
		borderRadius: 17,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		paddingHorizontal: 15,
		paddingVertical: Platform.OS === 'web' ? 14 : 13,
		fontSize: 15,
		fontWeight: '700',
		color: '#31515C',
	},
	inputHelp: {
		marginTop: 6,
		fontSize: 11,
		fontWeight: '700',
		color: '#8AA5AF',
	},
	memoInput: {
		minHeight: 120,
		paddingTop: 14,
	},
	memoCount: {
		marginTop: 6,
		fontSize: 11,
		fontWeight: '700',
		color: '#8AA5AF',
		textAlign: 'right',
	},
	submitButton: {
		minHeight: 56,
		backgroundColor: '#34B6D8',
		borderRadius: 19,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 18,
	},
	submitButtonDisabled: {
		opacity: 0.45,
	},
	submitButtonText: {
		fontSize: 16,
		fontWeight: '900',
		color: '#FFFFFF',
	},
	emptyCard: {
		backgroundColor: '#FFFFFF',
		borderRadius: 24,
		padding: 26,
		borderWidth: 1,
		borderColor: '#D8F1F8',
		alignItems: 'center',
	},
	errorCard: {
		backgroundColor: '#FFF8F8',
		borderRadius: 24,
		padding: 26,
		borderWidth: 1,
		borderColor: '#FFD4D4',
		alignItems: 'center',
	},
	emptyEmoji: {
		fontSize: 42,
		marginBottom: 10,
	},
	emptyTitle: {
		fontSize: 18,
		fontWeight: '900',
		color: '#31515C',
		textAlign: 'center',
	},
	errorTitle: {
		fontSize: 18,
		fontWeight: '900',
		color: '#B94747',
		textAlign: 'center',
	},
	emptyDescription: {
		marginTop: 8,
		fontSize: 14,
		lineHeight: 21,
		fontWeight: '700',
		color: '#7B98A2',
		textAlign: 'center',
	},
	errorDescription: {
		marginTop: 8,
		fontSize: 14,
		lineHeight: 21,
		fontWeight: '700',
		color: '#9B6666',
		textAlign: 'center',
	},
	retryButton: {
		marginTop: 18,
		backgroundColor: '#E8F8FC',
		borderRadius: 15,
		paddingHorizontal: 18,
		paddingVertical: 11,
	},
	retryButtonText: {
		color: '#1F8FB0',
		fontWeight: '900',
	},
});
