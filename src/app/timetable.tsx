import { LessonCalendar } from '@/components/lesson-calendar';
import { EventForm } from '@/components/event-form';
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
	lesson_type: string;
	lesson_date: string;
	start_time: string | null;
	end_time: string | null;
	pool_name: string;
	/** 내가 듣는 수업 */
	mine: boolean;
	/** 학생에게는 자기 수업의 이름만 온다 */
	student_name: string | null;
	/** 선생님을 바꾸기 전에 잡은 내 수업이면 그때 선생님 */
	other_teacher: string | null;
};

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

	const days = new Map<string, { mine: boolean }[]>();
	const mark = (date: string, mine: boolean) =>
		days.set(date, [...(days.get(date) ?? []), { mine }]);
	for (const lesson of data?.lessons ?? []) mark(lesson.lesson_date, lesson.mine);
	for (const event of data?.events ?? []) {
		for (const date of datesOf(event)) mark(date, false);
	}

	const today = data?.today ?? '';
	const selected = picked ?? today;
	const lessons = (data?.lessons ?? []).filter((l) => l.lesson_date === selected);
	const events = (data?.events ?? []).filter(
		(e) => e.start_date <= selected && selected <= e.end_date,
	);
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
		Alert.alert('일정을 지울까요?', event.title, [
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
										.join(' · ') || '시간 미정'}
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
							<Text style={styles.pool}>{event.title}</Text>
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
							</Text>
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
