import { LessonCalendar } from '@/components/lesson-calendar';
import { ClassStatus } from '@/components/class-status';
import { EventForm } from '@/components/event-form';
import { PhoneLink } from '@/components/phone-link';
import { TimetableNote } from '@/components/timetable-note';
import { P } from '@/constants/palette';
import { Alert } from '@/lib/alert';
import { api, isSignedOut, messageOf } from '@/lib/api';
import {
	dayName,
	lessonType,
	timeRange,
	type TeacherEvent,
} from '@/lib/lesson';
import { STAGES, teacherStep, type RequestRow } from '@/lib/request';
import { goBack } from '@/lib/navigation';
import { useHydrated } from '@/hooks/use-hydrated';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from 'react-native';

type Lesson = {
	id: string;
	/** 선생님이 열어 둔 수업을 신청한 것이면 그 일정 */
	event_id: string | null;
	/** 내 수업이거나 내 학생의 수업이면 그 신청과 단계 */
	request_id: string | null;
	stage: RequestRow['stage'] | null;
	/** 학생이 입금했다고 알린 시각 */
	sent_at: string | null;
	lesson_type: string;
	lesson_date: string;
	start_time: string | null;
	end_time: string | null;
	pool_name: string;
	/** 내가 듣는 수업 */
	mine: boolean;
	/** 자기 시간표를 보는 선생님에게만 온다 */
	student_id: string | null;
	/** 학생에게는 자기 수업의 이름만 온다 */
	student_name: string | null;
	/** 자기 시간표를 보는 선생님에게만 온다 */
	student_phone: string | null;
	/** 선생님을 바꾸기 전에 잡은 내 수업이면 그때 선생님 */
	other_teacher: string | null;
};

/** 아직 확정하지 않은 수업이면 그 단계 */
const stageOf = ({ stage }: Lesson) =>
	stage && stage !== 'confirmed'
		? STAGES.find((s) => s.stage === stage)?.label
		: null;

/** 시작부터 끝까지의 날짜 */
const datesOf = ({ start_date, end_date }: TeacherEvent) => {
	const dates: string[] = [];
	for (let t = Date.parse(start_date); t <= Date.parse(end_date); t += 86400_000) {
		dates.push(new Date(t).toISOString().slice(0, 10));
	}
	return dates;
};

type Timetable = {
	teacher: { name: string | null } | null;
	/** 한국 날짜 */
	today: string;
	/** 지난달 1일부터 */
	lessons: Lesson[];
	events: TeacherEvent[];
	note: string | null;
	/** 내 시간표라 일정과 안내글을 고칠 수 있다 */
	editable: boolean;
};

/** 선생님은 자기 시간표를, 학생은 자기를 수락한 선생님의 시간표만 본다. 둘 다인 관리자는 ?as=로 고른다. */
export default function TimetableScreen() {
	const { as } = useLocalSearchParams<{ as?: string }>();
	const hydrated = useHydrated();
	const [data, setData] = useState<Timetable | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [picked, setPicked] = useState<string | null>(null);
	/** 고치는 중인 일정의 id. 새로 넣는 중이면 new */
	const [writing, setWriting] = useState<string | null>(null);
	const [shown, setShown] = useState<string | null>(null);

	const load = useCallback(
		() =>
			api<Timetable>(`/timetable${as ? `?as=${encodeURIComponent(as)}` : ''}`)
				.then(setData)
				.catch((e) => {
					if (isSignedOut(e)) router.replace('/auth/login');
					else setError(messageOf(e));
				}),
		[as],
	);

	useEffect(() => {
		if (hydrated) void load();
	}, [load, hydrated]);

	// 열어 둔 수업에 들어간 학생은 그 수업 안에 보여준다.
	const inEvent = (lesson: Lesson) =>
		!!data?.events.some(({ id }) => id === lesson.event_id);
	const alone = (data?.lessons ?? []).filter((lesson) => !inEvent(lesson));

	const days = new Map<string, { mine: boolean }[]>();
	const mark = (date: string, mine: boolean) =>
		days.set(date, [...(days.get(date) ?? []), { mine }]);
	for (const lesson of alone) mark(lesson.lesson_date, lesson.mine);
	for (const event of data?.events ?? []) {
		for (const date of datesOf(event)) mark(date, !!event.my_request);
	}

	const today = data?.today ?? '';
	const selected = picked ?? today;
	const lessons = alone.filter((l) => l.lesson_date === selected);
	const events = (data?.events ?? []).filter(
		(e) => e.start_date <= selected && selected <= e.end_date,
	);
	/** 고른 날 오는 학생. 여러 날짜리 수업이면 그 기간 내내 온다. */
	const coming = data?.editable
		? data.lessons
				.filter(
					(l) =>
						lessons.includes(l) || events.some(({ id }) => id === l.event_id),
				)
				.sort((a, b) =>
					(a.start_time ?? '99').localeCompare(b.start_time ?? '99'),
				)
		: [];
	const next = [...days.keys()].filter((date) => date >= today).sort()[0];
	const open = (date: string) => {
		setPicked(date);
		setWriting(null);
		setShown(date.slice(0, 7));
	};

	const saved = async (date: string) => {
		await load();
		// 날짜를 옮겼으면 옮긴 날을 보여준다.
		if (writing !== 'new') open(date);
	};

	const remove = (event: TeacherEvent) =>
		Alert.alert(
			'일정을 지울까요?',
			event.taken
				? `${event.title}\n신청한 학생 ${event.taken}명의 수업도 취소되고, 학생에게 알려요.`
				: event.title,
			[
			{ text: '취소', style: 'cancel' },
			{
				text: '지우기',
				style: 'destructive',
				onPress: async () => {
					try {
						await api(`/teacher/events/${event.id}`, { method: 'DELETE' });
						await load();
					} catch (e) {
						Alert.alert('지우지 못했어요', messageOf(e));
					}
				},
			},
		]);

	return (
		<ScrollView style={styles.container} contentContainerStyle={styles.content}>
			<Pressable
				role="button"
				style={styles.backButton}
				onPress={() => goBack('/')}>
				<Text style={styles.backText}>← 뒤로</Text>
			</Pressable>

			<Text role="heading" style={styles.title}>
				수업 시간표
			</Text>

			{error ? (
				<Text style={styles.desc}>{error}</Text>
			) : !data ? (
				<ActivityIndicator style={styles.loading} color={P.teal} />
			) : !data.teacher ? (
				<Text style={styles.desc}>
					선생님이 등록 요청을 수락하면 그 선생님의 시간표가 보여요.
				</Text>
			) : (
				<>
					<Text style={styles.desc}>
						{data.teacher.name ?? '선생님'} 선생님의 일정이에요. 날짜를 누르면
						그날 일정이 보여요.
					</Text>

					<TimetableNote
						note={data.note}
						editable={data.editable}
						onSaved={load}
					/>

					<LessonCalendar
						month={shown ?? today.slice(0, 7)}
						onMonth={setShown}
						selected={selected}
						onSelect={open}
						today={today}
						days={days}
					/>

					<View style={styles.dayRow}>
						<Text role="heading" style={styles.day}>
							{dayName(selected)}
							{selected === today ? ' · 오늘' : ''}
						</Text>
						{selected !== today || (shown && shown !== today.slice(0, 7)) ? (
							<Pressable
								role="button"
								style={styles.link}
								onPress={() => open(today)}>
								<Text style={styles.linkText}>오늘로</Text>
							</Pressable>
						) : null}
					</View>

					{coming.length ? (
						<View style={styles.coming}>
							<Text style={styles.comingTitle}>
								👥 이날 오는 학생{' '}
								{new Set(coming.map(({ student_id }) => student_id)).size}명
							</Text>
							{coming.map((lesson) => (
								<View key={lesson.id} style={styles.student}>
									<View style={styles.studentText}>
										<Text style={styles.studentName}>
											{lesson.student_name ?? '이름 없음'}
										</Text>
										<Text style={styles.info}>
											{timeRange(lesson.start_time, lesson.end_time)} ·{' '}
											{events.find(({ id }) => id === lesson.event_id)?.title ??
												lesson.pool_name}
											{lesson.stage ? ` · ${teacherStep({ stage: lesson.stage, sent_at: lesson.sent_at })}` : ''}
										</Text>
										<Pressable
											role="link"
											style={styles.link}
											onPress={() =>
												router.push(`/request?id=${lesson.request_id}&as=teacher`)
											}>
											<Text style={styles.linkText}>신청 내용과 메모 ›</Text>
										</Pressable>
									</View>
									{lesson.student_phone ? (
										<PhoneLink
											phone={lesson.student_phone}
											name={lesson.student_name ?? '학생'}
										/>
									) : null}
								</View>
							))}
						</View>
					) : null}

					{events.map((event) => writing === event.id ? (
						<EventForm
							key={event.id}
							date={selected}
							event={event}
							onSaved={saved}
							onClose={() => setWriting(null)}
						/>
					) : (
						<View key={event.id} style={styles.lesson}>
							<View style={styles.row}>
								<Text style={styles.time}>
									{[
										event.start_date !== event.end_date &&
											`${dayName(event.start_date)} ~ ${dayName(event.end_date)}`,
										event.start_time,
									]
										.filter(Boolean)
										.join(' · ') || (event.is_off ? '하루 종일' : '시간 미정')}
								</Text>
								{data.editable ? (
									<View style={styles.actions}>
										<Pressable
											role="button"
											aria-label={`${event.title} 수정`}
											style={styles.action}
											onPress={() => setWriting(event.id)}>
											<Text style={styles.linkText}>수정</Text>
										</Pressable>
										<Pressable
											role="button"
											aria-label={`${event.title} 지우기`}
											style={styles.action}
											onPress={() => remove(event)}>
											<Text style={styles.removeText}>지우기</Text>
										</Pressable>
									</View>
								) : null}
							</View>
							<Text style={styles.pool}>
								{event.is_off ? '🚫 휴무 · ' : ''}
								{event.title}
							</Text>
							<ClassStatus
								event={event}
								editable={data.editable}
								past={event.start_date < today}
								students={
									data.editable
										? data.lessons
												.filter((lesson) => lesson.event_id === event.id)
												.map(({ student_name }) => student_name ?? '이름 없음')
										: []
								}
								onChanged={load}
							/>
							{event.memo ? <Text style={styles.info}>{event.memo}</Text> : null}
						</View>
					))}

					{lessons.map((lesson) => (
						<View
							key={lesson.id}
							style={[styles.lesson, lesson.mine && styles.mine]}>
							<View style={styles.row}>
								<Text style={styles.time}>
									{timeRange(lesson.start_time, lesson.end_time)}
								</Text>
								{lesson.mine ? (
									<Text style={styles.badge}>내 수업</Text>
								) : null}
							</View>
							<Text style={styles.pool}>{lesson.pool_name}</Text>
							<Text style={styles.info}>
								{lessonType(lesson.lesson_type)}
								{lesson.student_name && !lesson.mine
									? ` · ${lesson.student_name}`
									: ''}
								{lesson.other_teacher
									? ` · ${lesson.other_teacher} 선생님`
									: ''}
								{stageOf(lesson) ? ` · ${stageOf(lesson)}` : ''}
							</Text>
							{lesson.mine && !data.editable ? (
								<Pressable
									role="link"
									style={styles.link}
									onPress={() =>
										router.push(`/request?id=${lesson.request_id}&as=student`)
									}>
									<Text style={styles.linkText}>신청 내용과 메모 ›</Text>
								</Pressable>
							) : null}
						</View>
					))}

					{lessons.length + events.length === 0 ? (
						<View style={styles.lesson}>
							<Text style={styles.empty}>
								{next ? '이날은 일정이 없어요.' : '아직 예정된 일정이 없어요.'}
							</Text>
							{next ? (
								<Pressable
									role="button"
									style={styles.link}
									onPress={() => open(next)}>
									<Text style={styles.linkText}>
										다음 일정 보기: {dayName(next)}
									</Text>
								</Pressable>
							) : null}
						</View>
					) : null}

					{!data.editable ? null : writing === 'new' ? (
						<EventForm
							key={selected}
							date={selected}
							onSaved={saved}
							onClose={() => setWriting(null)}
						/>
					) : (
						<Pressable
							role="button"
							style={styles.add}
							onPress={() => setWriting('new')}>
							<Text style={styles.addText}>+ 이날 일정 추가</Text>
						</Pressable>
					)}
				</>
			)}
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
		paddingHorizontal: 14,
		paddingVertical: 9,
		marginBottom: 18,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	backText: {
		fontWeight: '600',
		color: P.ink,
	},
	title: {
		fontSize: 30,
		fontWeight: '700',
		color: P.ink,
	},
	desc: {
		marginTop: 8,
		marginBottom: 16,
		fontSize: 15,
		lineHeight: 22,
		color: P.muted,
	},
	loading: {
		marginTop: 40,
	},
	dayRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		minHeight: 44,
		marginTop: 12,
		marginBottom: 4,
	},
	link: {
		minHeight: 44,
		justifyContent: 'center',
	},
	linkText: {
		fontSize: 14,
		fontWeight: '700',
		color: P.teal,
	},
	add: {
		height: 48,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
		backgroundColor: P.tint,
	},
	addText: {
		fontSize: 15,
		fontWeight: '700',
		color: P.ink,
	},
	actions: {
		flexDirection: 'row',
	},
	action: {
		minHeight: 44,
		marginVertical: -10,
		paddingLeft: 12,
		justifyContent: 'center',
	},
	removeText: {
		fontSize: 13,
		fontWeight: '600',
		color: P.muted,
	},
	empty: {
		fontSize: 14,
		color: P.muted,
	},
	day: {
		fontSize: 16,
		fontWeight: '700',
		color: P.ink,
	},
	coming: {
		padding: 16,
		marginBottom: 10,
		borderRadius: 14,
		backgroundColor: P.tint,
	},
	comingTitle: {
		fontSize: 15,
		fontWeight: '700',
		color: P.ink,
	},
	student: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: 10,
		marginTop: 10,
	},
	studentText: {
		flex: 1,
	},
	studentName: {
		fontSize: 15,
		fontWeight: '700',
		color: P.ink,
	},
	lesson: {
		padding: 16,
		marginBottom: 10,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	mine: {
		borderColor: P.teal,
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	time: {
		flexShrink: 1,
		fontSize: 14,
		fontWeight: '700',
		color: P.teal,
	},
	badge: {
		paddingHorizontal: 10,
		paddingVertical: 4,
		borderRadius: 999,
		overflow: 'hidden',
		backgroundColor: P.tint,
		fontSize: 12,
		fontWeight: '600',
		color: P.teal,
	},
	pool: {
		marginTop: 6,
		fontSize: 16,
		fontWeight: '700',
		color: P.ink,
	},
	info: {
		marginTop: 4,
		fontSize: 14,
		color: P.muted,
	},
});
