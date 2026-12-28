import { AdminCard } from '@/components/admin-card';
import { PushPrompt } from '@/components/push-prompt';
import { PhoneLink } from '@/components/phone-link';
import { CertificateButton } from '@/components/certificate-button';
import { InviteButton } from '@/components/invite-button';
import { RoleSwitch } from '@/components/role-switch';
import { LeftTasks, type Task } from '@/components/left-tasks';
import { MoneyInput } from '@/components/money-input';
import { RequestRow } from '@/components/request-row';
import { OceanHeader } from '@/components/ocean';
import { WebPushCard } from '@/components/web-push-card';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, getMe, homeOf, isSignedOut, messageOf } from '@/lib/api';
import { dayName, lessonType, timeRange } from '@/lib/lesson';
import { StepList, type Progress } from '@/components/step-list';
import { TEACHER_STEPS, teacherStep, won } from '@/lib/request';
import { registerAndSavePushToken } from '@/lib/pushNotifications';
import { router, type Href } from 'expo-router';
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

type From = {
	id: string;
	student_id: string;
	student_name: string | null;
	student_phone: string | null;
};

type TeacherHome = {
	name: string;
	counts: { students: number; pools: number };
	registrations: (From & {
		course_name: string;
		level: string | null;
		memo: string | null;
		/** 이 과정의 수업료를 이미 안내한 적이 있다 */
		charged: 0 | 1;
		default_fee: number | null;
	})[];
	tasks: (From & {
		course_name: string;
		title: string;
		target_value: string | null;
	})[];
	schedules: (From & {
		lesson_type: string;
		requested_date: string;
		requested_start_time: string | null;
		requested_end_time: string | null;
		memo: string | null;
		pool_name: string;
		/** 다른 날짜를 제안하고 답을 기다리는 중 */
		proposed_date: string | null;
		proposed_time: string | null;
		memos: number;
		default_fee: number | null;
	})[];
	/** 수업을 신청한 학생들의 수행과제 전부 */
	student_tasks: Task[];
	/** 진행 중인 신청과 앞으로 있을 확정된 수업 */
	progress: Progress[];
	/** 아직 확인하지 않은 과정 수업료 */
	tuitions: {
		id: string;
		fee: number;
		sent_at: string | null;
		course_name: string;
		student_name: string | null;
	}[];
	has_pay_url: boolean;
};

type Item = {
	kind: '등록' | '과제' | '일정';
	id: string;
	title: string;
	text: string;
	memo?: string | null;
	memos?: number;
	/** 승인할 때 학생에게 안내할 금액. 없으면 받을 금액이 없는 요청 */
	fee?: { label: string; value: number | null };
	/** 제안한 날짜에 학생이 답하기를 기다린다 */
	waiting?: string | null;
};

type Student = { id: string; name: string; phone: string | null; items: Item[] };

const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(' · ');

/** 한 학생이 보낸 요청을 종류와 상관없이 한데 모은다. */
function byStudent(home: TeacherHome): Student[] {
	const students = new Map<string, Student>();
	const add = (from: From, item: Item) => {
		const student = students.get(from.student_id) ?? {
			id: from.student_id,
			name: from.student_name ?? '이름 없는 학생',
			phone: from.student_phone,
			items: [],
		};
		student.items.push(item);
		students.set(from.student_id, student);
	};

	for (const r of home.registrations) {
		add(r, {
			kind: '등록',
			id: r.id,
			title: `${r.course_name} 과정 등록`,
			text: r.level ? `레벨 ${r.level}` : '',
			memo: r.memo,
			fee: r.charged ? undefined : { label: '수업료', value: r.default_fee },
		});
	}
	for (const t of home.tasks) {
		add(t, {
			kind: '과제',
			id: t.id,
			title: t.title,
			text: join(t.course_name, t.target_value && `기준 ${t.target_value}`),
		});
	}
	for (const s of home.schedules) {
		add(s, {
			kind: '일정',
			id: s.id,
			title: join(dayName(s.requested_date), s.pool_name),
			text: join(
				lessonType(s.lesson_type),
				timeRange(s.requested_start_time, s.requested_end_time),
			),
			memo: s.memo,
			memos: s.memos,
			fee: s.proposed_date
				? undefined
				: { label: '입장료', value: s.default_fee },
			waiting:
				s.proposed_date &&
				`${dayName(s.proposed_date)} ${s.proposed_time ?? ''} 제안함 · 학생의 답을 기다려요`,
		});
	}

	return [...students.values()];
}

async function answer(items: Item[], approve: boolean) {
	// 등록부터 처리한다. 과제는 한 번에 보내서 학생에게 알림이 한 번만 가게 한다.
	for (const item of items.filter(({ kind }) => kind === '등록')) {
		await api(`/teacher/student-requests/${item.id}`, {
			body: { approve, fee: item.fee?.value },
		});
	}

	const tasks = items.filter(({ kind }) => kind === '과제');
	if (tasks.length) {
		await api('/teacher/task-requests', {
			body: { ids: tasks.map(({ id }) => id), approve },
		});
	}

	for (const item of items.filter(({ kind }) => kind === '일정')) {
		await api(`/teacher/schedule-requests/${item.id}`, {
			body: { approve, fee: item.fee?.value },
		});
	}
}

export default function TeacherHomePage() {
	const [home, setHome] = useState<TeacherHome | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [refreshing, setRefreshing] = useState(false);
	const [busy, setBusy] = useState(false);
	/** 이번 승인에서만 고친 금액 (요청 id → 금액) */
	const [fees, setFees] = useState<Record<string, number | null>>({});
	/** 관리자는 선생님이면서 학생이다 */
	const [both, setBoth] = useState(false);

	/** quiet: 뒤에서 새로 불러오는 중. 실패해도 보던 화면을 그대로 둔다. */
	const load = useCallback(async (quiet = false) => {
		try {
			const me = await getMe();

			setBoth(me.is_admin);
			if (homeOf(me) !== '/teacher' && !me.is_admin) {
				router.replace(homeOf(me));
				return;
			}

			setHome(await api<TeacherHome>('/teacher/home'));
			setLoadError(null);
		} catch (error) {
			if (isSignedOut(error)) {
				router.replace('/auth/login');
				return;
			}

			if (!quiet) setLoadError(messageOf(error));
		}
	}, []);

	useEffect(() => {
		void load();
		void registerAndSavePushToken();

		// 학생이 새로 보낸 요청이 저절로 뜨도록
		const web = Platform.OS === 'web';
		const look = () => {
			if (!web || document.visibilityState === 'visible') void load(true);
		};
		const timer = setInterval(look, 30_000);
		if (web) document.addEventListener('visibilitychange', look);

		return () => {
			clearInterval(timer);
			if (web) document.removeEventListener('visibilitychange', look);
		};
	}, [load]);

	const refresh = async () => {
		setRefreshing(true);
		await load();
		setRefreshing(false);
	};

	const decide = async (items: Item[], approve: boolean) => {
		if (busy) return;
		setBusy(true);

		try {
			await answer(items, approve);
			// 보던 자리 그대로 두고 처리한 줄만 바로 없앤다.
			const left = ({ id }: { id: string }) =>
				!items.some((item) => item.id === id);
			setHome(
				(now) =>
					now && {
						...now,
						registrations: now.registrations.filter(left),
						tasks: now.tasks.filter(left),
						schedules: now.schedules.filter(left),
					},
			);
		} catch (error) {
			Alert.alert('처리 실패', messageOf(error));
		}

		await load(true);
		setBusy(false);
	};

	const confirmTuition = (tuition: TeacherHome['tuitions'][number]) =>
		Alert.alert(
			'수업료 입금을 확인했나요?',
			`${tuition.student_name ?? '이름 없음'} · ${tuition.course_name} · ${won(tuition.fee)}`,
			[
				{ text: '아니요', style: 'cancel' },
				{
					text: '입금 확인',
					onPress: async () => {
						try {
							await api(`/teacher/tuitions/${tuition.id}/paid`, { method: 'POST' });
						} catch (error) {
							Alert.alert('처리 실패', messageOf(error));
						}
						await load(true);
					},
				},
			],
		);

	const confirmReject = (student: Student, item: Item) =>
		Alert.alert(`${item.kind} 요청을 거절할까요?`, `${student.name} · ${item.title}`, [
			{ text: '취소', style: 'cancel' },
			{
				text: '거절',
				style: 'destructive',
				onPress: () => void decide([item], false),
			},
		]);

	if (!home) {
		return (
			<View style={styles.center}>
				{loadError ? (
					<>
						<Text style={styles.quietText}>{loadError}</Text>
						<Pressable
							role="button"
							style={[styles.approve, styles.retry]}
							onPress={() => void load()}>
							<Text style={styles.approveText}>다시 불러오기</Text>
						</Pressable>
					</>
				) : (
					<ActivityIndicator size="large" color={P.teal} />
				)}
			</View>
		);
	}

	const students = byStudent(home).map((student) => ({
		...student,
		items: student.items.map((item) =>
			item.fee && item.id in fees
				? { ...item, fee: { ...item.fee, value: fees[item.id] } }
				: item,
		),
	}));
	const total = students.reduce((sum, { items }) => sum + items.length, 0);
	const menu: { icon: string; title: string; text: string; href: Href }[] = [
		{
			icon: '👥',
			title: '내 학생',
			text: `${home.counts.students}명`,
			href: '/teacher/students',
		},
		{ icon: '🗓️', title: '시간표', text: '수업 달력', href: '/timetable?as=teacher' },
		{
			icon: '📣',
			title: '특가와 투어',
			text: '학생 홈에 알리기',
			href: '/teacher/promotions',
		},
		{
			icon: '🏊',
			title: '활동 풀장',
			text: `${home.counts.pools}곳`,
			href: '/teacher/pools',
		},
		{
			icon: '🏷️',
			title: '우리 단체 앱',
			text: '이름과 로고',
			href: '/teacher/brand',
		},
		{
			icon: '💳',
			title: '입금과 채팅',
			text: home.has_pay_url ? '송금 링크, 금액' : '송금 링크를 등록해 주세요',
			href: '/teacher/payment',
		},
	];

	return (
		<ScrollView
			style={styles.container}
			contentContainerStyle={styles.content}
			refreshControl={
				<RefreshControl
					refreshing={refreshing}
					onRefresh={() => void refresh()}
					tintColor={P.teal}
				/>
			}>
			<OceanHeader
				title="선생님 홈"
				text={`${home.name} 선생님, 오늘 수업도 안전하게 진행해요!`}>
				<InviteButton admin={both} />
				<Pressable
					role="button"
					style={styles.settingsButton}
					onPress={() => router.push('/settings')}>
					<Text style={styles.settingsText}>설정</Text>
				</Pressable>
			</OceanHeader>

			{both ? <RoleSwitch role="teacher" /> : null}

			<PushPrompt role="teacher" />
			<CertificateButton />
			<WebPushCard ask />

			<View style={styles.heading}>
				<Text role="heading" style={styles.headingText}>
					승인 요청
				</Text>
				{total ? <Text style={styles.count}>{total}</Text> : null}
			</View>

			{total === 0 ? (
				<View style={styles.card}>
					<Text style={styles.quietText}>기다리는 요청이 없어요.</Text>
				</View>
			) : null}

			{students.map((student) => (
				<View key={student.id} style={styles.card}>
					<View style={styles.person}>
						<View style={styles.grow}>
							<Text style={styles.name}>{student.name}</Text>
							{student.phone ? (
								<PhoneLink phone={student.phone} name={student.name} />
							) : null}
						</View>
						{student.items.filter(({ waiting }) => !waiting).length > 1 ? (
							<Pressable
								role="button"
								style={[styles.approve, busy && styles.disabled]}
								disabled={busy}
								onPress={() =>
									void decide(
										student.items.filter(({ waiting }) => !waiting),
										true,
									)
								}>
								<Text style={styles.approveText}>모두 승인</Text>
							</Pressable>
						) : null}
					</View>

					{student.items.map((item) => (
						<View key={item.kind + item.id} style={styles.item}>
							<View style={styles.grow}>
								<Text style={styles.kind}>{item.kind}</Text>
								<Text style={styles.itemTitle}>{item.title}</Text>
								{item.text ? <Text style={styles.text}>{item.text}</Text> : null}
								{item.memo ? (
									<Text style={styles.text}>“{item.memo}”</Text>
								) : null}
								{item.fee ? (
									<View style={styles.fee}>
										<Text style={styles.text}>{item.fee.label}</Text>
										<View style={styles.feeInput}>
											<MoneyInput
												label={`${student.name} ${item.title} ${item.fee.label}`}
												placeholder="금액 없음"
												value={item.fee.value}
												onChange={(value) =>
													setFees((now) => ({ ...now, [item.id]: value }))
												}
											/>
										</View>
										<Text style={styles.text}>원</Text>
									</View>
								) : null}
								{item.waiting ? (
									<Text style={styles.text}>{item.waiting}</Text>
								) : null}
								{item.kind === '일정' ? (
									<Pressable
										role="link"
										style={styles.more}
										onPress={() =>
											router.push(`/request?id=${item.id}&as=teacher`)
										}>
										<Text style={styles.moreText}>
											신청 내용 · 메모{item.memos ? ` ${item.memos}` : ''} ›
										</Text>
									</Pressable>
								) : null}
							</View>
							<Pressable
								role="button"
								aria-label={`${student.name} ${item.title} 거절`}
								style={styles.reject}
								disabled={busy}
								onPress={() => confirmReject(student, item)}>
								<Text style={styles.rejectText}>거절</Text>
							</Pressable>
							{item.waiting ? null : <Pressable
								role="button"
								aria-label={`${student.name} ${item.title} 승인`}
								style={[
									styles.approve,
									student.items.length > 1 && styles.soft,
									busy && styles.disabled,
								]}
								disabled={busy}
								onPress={() => void decide([item], true)}>
								<Text
									style={[
										styles.approveText,
										student.items.length > 1 && styles.softText,
									]}>
									승인
								</Text>
							</Pressable>}
						</View>
					))}

					{student.items.some(({ kind }) => kind === '일정') ? (
						<LeftTasks
							tasks={home.student_tasks.filter(
								({ student_id }) => student_id === student.id,
							)}
						/>
					) : null}
				</View>
			))}

			{home.tuitions.length ? (
				<View style={styles.card}>
					<Text style={styles.sectionTitle}>💳 과정 수업료</Text>
					{home.tuitions.map((tuition) => (
						<View key={tuition.id} style={styles.item}>
							<View style={styles.grow}>
								<Text style={styles.itemTitle}>
									{tuition.student_name ?? '이름 없음'} · {tuition.course_name}
								</Text>
								<Text style={styles.text}>
									{won(tuition.fee)}
									{tuition.sent_at ? ' · 학생이 입금했대요' : ' · 입금 대기'}
								</Text>
							</View>
							<Pressable
								role="button"
								aria-label={`${tuition.student_name} ${tuition.course_name} 수업료 입금 확인`}
								style={styles.approve}
								onPress={() => confirmTuition(tuition)}>
								<Text style={styles.approveText}>입금 확인</Text>
							</Pressable>
						</View>
					))}
				</View>
			) : null}

			{home.progress.length ? (
				<View style={styles.card}>
					<Text style={styles.sectionTitle}>📅 수업 진행 상황</Text>
					{TEACHER_STEPS.map((step) => {
						const rows = home.progress.filter((r) => teacherStep(r) === step);
						if (!rows.length) return null;
						// 확정된 수업은 가까운 것만 보여준다. 나머지는 시간표에 있다.
						const shown = step === '확정 완료' ? rows.slice(0, 5) : rows;
						return (
							<View key={step}>
								<Text style={styles.stepName}>
									{step} {rows.length}
								</Text>
								{step === '입금 확인할 차례' || step === '풀장 예약할 차례' ? (
									<StepList
										rows={rows}
										to={step === '입금 확인할 차례' ? 'paid' : 'confirmed'}
										onDone={() => load(true)}
									/>
								) : (
									shown.map((request) => (
										<RequestRow key={request.id} request={request} as="teacher" />
									))
								)}
								{shown.length < rows.length ? (
									<Pressable role="link" onPress={() => router.push('/timetable')}>
										<Text style={styles.moreClasses}>
											시간표에서 {rows.length - shown.length}개 더 보기 ›
										</Text>
									</Pressable>
								) : null}
							</View>
						);
					})}
				</View>
			) : null}

			<View style={styles.menu}>
				{menu.map(({ icon, title, text, href }) => (
					<Pressable
						key={title}
						role="link"
						style={styles.tile}
						onPress={() => router.push(href)}>
						<Text style={styles.tileIcon}>{icon}</Text>
						<View style={styles.grow}>
							<Text style={styles.tileTitle}>{title}</Text>
							<Text style={styles.tileText}>{text}</Text>
						</View>
					</Pressable>
				))}
			</View>

			<AdminCard />
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	center: {
		flex: 1,
		padding: 24,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.mist,
	},
	container: {
		flex: 1,
		backgroundColor: P.mist,
	},
	content: {
		paddingHorizontal: 24,
		paddingBottom: 48,
	},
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
	heading: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginBottom: 12,
	},
	headingText: {
		fontSize: 20,
		fontWeight: '700',
		letterSpacing: -0.5,
		color: P.ink,
	},
	count: {
		minWidth: 24,
		paddingHorizontal: 7,
		borderRadius: 12,
		overflow: 'hidden',
		backgroundColor: P.teal,
		fontSize: 13,
		lineHeight: 24,
		fontWeight: '700',
		textAlign: 'center',
		color: '#FFFFFF',
	},
	card: {
		padding: 16,
		marginBottom: 12,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	quietText: {
		fontSize: 14,
		textAlign: 'center',
		color: P.muted,
	},
	person: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		paddingBottom: 12,
	},
	grow: {
		flex: 1,
	},
	name: {
		fontSize: 17,
		fontWeight: '700',
		color: P.ink,
	},
	item: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingVertical: 12,
		borderTopWidth: 1,
		borderTopColor: P.line,
	},
	stepName: { marginTop: 14, fontSize: 14, fontWeight: '700', color: P.teal },
	moreClasses: { paddingVertical: 12, fontSize: 14, fontWeight: '700', color: P.teal },
	sectionTitle: {
		marginBottom: 12,
		fontSize: 16,
		fontWeight: '700',
		color: P.ink,
	},
	fee: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		marginTop: 6,
	},
	feeInput: {
		flexShrink: 1,
		width: 112,
	},
	more: {
		alignSelf: 'flex-start',
		minHeight: 40,
		justifyContent: 'center',
	},
	moreText: {
		fontSize: 13,
		fontWeight: '700',
		color: P.teal,
	},
	kind: {
		fontSize: 12,
		fontWeight: '700',
		color: P.teal,
	},
	itemTitle: {
		marginTop: 2,
		fontSize: 15,
		fontWeight: '600',
		color: P.ink,
	},
	text: {
		marginTop: 2,
		fontSize: 13,
		lineHeight: 19,
		color: P.muted,
	},
	approve: {
		minHeight: 44,
		paddingHorizontal: 16,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.teal,
	},
	approveText: {
		fontSize: 14,
		fontWeight: '700',
		color: '#FFFFFF',
	},
	soft: {
		backgroundColor: P.tint,
	},
	softText: {
		color: P.teal,
	},
	retry: {
		marginTop: 14,
	},
	reject: {
		minHeight: 44,
		paddingHorizontal: 10,
		alignItems: 'center',
		justifyContent: 'center',
	},
	rejectText: {
		fontSize: 14,
		fontWeight: '600',
		color: P.muted,
	},
	disabled: {
		opacity: 0.6,
	},
	menu: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 10,
		marginTop: 8,
		marginBottom: 14,
	},
	tile: {
		flexGrow: 1,
		flexBasis: '45%',
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
		padding: 14,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	tileIcon: {
		fontSize: 22,
	},
	tileTitle: {
		fontSize: 14,
		fontWeight: '700',
		color: P.ink,
	},
	tileText: {
		marginTop: 2,
		fontSize: 12,
		color: P.muted,
	},
});
