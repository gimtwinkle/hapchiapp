import { LessonCalendar } from '@/components/lesson-calendar';
import { P } from '@/constants/palette';
import { api, isSignedOut, messageOf } from '@/lib/api';
import { dayName, lessonType, timeRange } from '@/lib/lesson';
import { goBack } from '@/lib/navigation';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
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
};

type Timetable = {
	teacher: { name: string | null } | null;
	/** 한국 날짜 */
	today: string;
	/** 지난달 1일부터 */
	lessons: Lesson[];
};

/** 선생님은 자기 시간표를, 학생은 자기를 수락한 선생님의 시간표만 본다. */
export default function TimetableScreen() {
	const [data, setData] = useState<Timetable | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [picked, setPicked] = useState<string | null>(null);
	const [shown, setShown] = useState<string | null>(null);

	useEffect(() => {
		api<Timetable>('/timetable')
			.then(setData)
			.catch((e) => {
				if (isSignedOut(e)) router.replace('/auth/login');
				else setError(messageOf(e));
			});
	}, []);

	const days = new Map<string, Lesson[]>();
	for (const lesson of data?.lessons ?? []) {
		days.set(lesson.lesson_date, [
			...(days.get(lesson.lesson_date) ?? []),
			lesson,
		]);
	}

	const today = data?.today ?? '';
	const selected = picked ?? today;
	const lessons = days.get(selected) ?? [];
	const next = data?.lessons.find((l) => l.lesson_date >= today)?.lesson_date;
	const open = (date: string) => {
		setPicked(date);
		setShown(date.slice(0, 7));
	};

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
						{data.teacher.name ?? '선생님'} 선생님의 수업이에요. 날짜를 누르면
						그날 수업이 보여요.
					</Text>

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
							</Text>
						</View>
					))}

					{lessons.length === 0 ? (
						<View style={styles.lesson}>
							<Text style={styles.empty}>
								{next ? '이날은 수업이 없어요.' : '아직 예정된 수업이 없어요.'}
							</Text>
							{next ? (
								<Pressable
									role="button"
									style={styles.link}
									onPress={() => open(next)}>
									<Text style={styles.linkText}>
										다음 수업 보기: {dayName(next)}
									</Text>
								</Pressable>
							) : null}
						</View>
					) : null}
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
