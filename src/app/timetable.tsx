import { P } from '@/constants/palette';
import { api, isSignedOut, messageOf } from '@/lib/api';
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

type Timetable = { teacher: { name: string | null } | null; lessons: Lesson[] };

const TYPES: Record<string, string> = {
	freediving: '프리다이빙',
	mermaid: '머메이드',
	scuba: '스쿠버',
};

const dayName = (date: string) =>
	new Date(`${date}T00:00:00Z`).toLocaleDateString('ko-KR', {
		timeZone: 'UTC',
		month: 'long',
		day: 'numeric',
		weekday: 'short',
	});

const timeOf = ({ start_time, end_time }: Lesson) =>
	start_time && end_time
		? `${start_time.slice(0, 5)}~${end_time.slice(0, 5)}`
		: '시간 협의';

/** 선생님은 자기 시간표를, 학생은 자기를 수락한 선생님의 시간표만 본다. */
export default function TimetableScreen() {
	const [data, setData] = useState<Timetable | null>(null);
	const [error, setError] = useState<string | null>(null);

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
						{data.teacher.name ?? '선생님'} 선생님의 오늘부터의 수업이에요.
					</Text>

					{days.size === 0 ? (
						<View style={styles.lesson}>
							<Text style={styles.info}>아직 예정된 수업이 없어요.</Text>
						</View>
					) : null}

					{[...days].map(([date, lessons]) => (
						<View key={date}>
							<Text role="heading" style={styles.day}>
								{dayName(date)}
							</Text>

							{lessons.map((lesson) => (
								<View
									key={lesson.id}
									style={[styles.lesson, lesson.mine && styles.mine]}>
									<View style={styles.row}>
										<Text style={styles.time}>{timeOf(lesson)}</Text>
										{lesson.mine ? (
											<Text style={styles.badge}>내 수업</Text>
										) : null}
									</View>
									<Text style={styles.pool}>{lesson.pool_name}</Text>
									<Text style={styles.info}>
										{TYPES[lesson.lesson_type] ?? lesson.lesson_type}
										{lesson.student_name && !lesson.mine
											? ` · ${lesson.student_name}`
											: ''}
									</Text>
								</View>
							))}
						</View>
					))}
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
	day: {
		marginTop: 10,
		marginBottom: 10,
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
