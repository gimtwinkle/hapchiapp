import { P } from '@/constants/palette';
import { dayName } from '@/lib/lesson';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

/** 2027-03, 1 → 2027-04 */
const addMonth = (month: string, by: number) => {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

/** 일요일부터 시작하는 주 단위 날짜. 이 달이 아닌 칸은 null. */
const weeksOf = (month: string) => {
	const [y, m] = month.split('-').map(Number);
	const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
	const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
	return Array.from({ length: Math.ceil((blanks + length) / 7) }, (_, w) =>
		Array.from({ length: 7 }, (_, d) => {
			const day = w * 7 + d - blanks + 1;
			return day < 1 || day > length
				? null
				: `${month}-${String(day).padStart(2, '0')}`;
		}),
	);
};

type Props = {
	/** YYYY-MM */
	month: string;
	onMonth: (month: string) => void;
	/** YYYY-MM-DD */
	selected: string;
	onSelect: (date: string) => void;
	today: string;
	/** 날짜별 수업과 일정. mine은 내가 듣는 수업이라 진하게 보인다. */
	days: Map<string, { mine: boolean }[]>;
	/** 고를 수 없는 날 */
	disabled?: (date: string) => boolean;
};

export function LessonCalendar({
	month,
	onMonth,
	selected,
	onSelect,
	today,
	days,
	disabled,
}: Props) {
	const [year, monthNo] = month.split('-').map(Number);

	return (
		<View style={styles.card}>
			<View style={styles.head}>
				<Pressable
					role="button"
					aria-label="이전 달"
					style={styles.arrow}
					onPress={() => onMonth(addMonth(month, -1))}>
					<Text style={styles.arrowText}>‹</Text>
				</Pressable>
				<Text role="heading" aria-live="polite" style={styles.month}>
					{year}년 {monthNo}월
				</Text>
				<Pressable
					role="button"
					aria-label="다음 달"
					style={styles.arrow}
					onPress={() => onMonth(addMonth(month, 1))}>
					<Text style={styles.arrowText}>›</Text>
				</Pressable>
			</View>

			<View style={styles.week} aria-hidden>
				{WEEK.map((name, i) => (
					<Text key={name} style={[styles.weekName, i === 0 && styles.sunday]}>
						{name}
					</Text>
				))}
			</View>

			{weeksOf(month).map((week, w) => (
				<View key={w} style={styles.week}>
					{week.map((date, i) => {
						if (!date) return <View key={i} style={styles.cell} />;
						const lessons = days.get(date) ?? [];
						const on = date === selected;
						const off = disabled?.(date) ?? false;
						return (
							<Pressable
								key={date}
								role="button"
								aria-label={`${dayName(date)}${date === today ? ', 오늘' : ''}, ${
									off
										? '고를 수 없음'
										: lessons.length
											? `일정 ${lessons.length}개`
											: '일정 없음'
								}`}
								aria-selected={on}
								style={[styles.cell, off && styles.off]}
								disabled={off}
								onPress={() => onSelect(date)}>
								<View
									style={[
										styles.day,
										date === today && styles.today,
										on && styles.on,
									]}>
									<Text
										style={[
											styles.dayText,
											i === 0 && styles.sunday,
											on && styles.onText,
										]}>
										{Number(date.slice(8))}
									</Text>
								</View>
								<View style={styles.dots}>
									{lessons.slice(0, 3).map((lesson, n) => (
										<View
											key={n}
											style={[styles.dot, lesson.mine && styles.dotMine]}
										/>
									))}
								</View>
							</Pressable>
						);
					})}
				</View>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	card: {
		padding: 12,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: P.line,
		backgroundColor: '#FFFFFF',
	},
	off: {
		opacity: 0.3,
	},
	head: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		marginBottom: 6,
	},
	month: {
		fontSize: 18,
		fontWeight: '700',
		color: P.ink,
	},
	arrow: {
		width: 44,
		height: 44,
		alignItems: 'center',
		justifyContent: 'center',
	},
	arrowText: {
		fontSize: 28,
		lineHeight: 32,
		color: P.teal,
	},
	week: {
		flexDirection: 'row',
	},
	weekName: {
		flex: 1,
		paddingVertical: 6,
		textAlign: 'center',
		fontSize: 12,
		fontWeight: '600',
		color: P.muted,
	},
	sunday: {
		color: '#C2410C',
	},
	cell: {
		flex: 1,
		height: 50,
		alignItems: 'center',
		paddingTop: 3,
	},
	day: {
		width: 34,
		height: 34,
		borderRadius: 17,
		borderWidth: 1.5,
		borderColor: 'transparent',
		alignItems: 'center',
		justifyContent: 'center',
	},
	today: {
		borderColor: P.teal,
	},
	on: {
		borderColor: P.teal,
		backgroundColor: P.teal,
	},
	dayText: {
		fontSize: 15,
		fontWeight: '600',
		color: P.ink,
	},
	onText: {
		color: '#FFFFFF',
	},
	dots: {
		flexDirection: 'row',
		gap: 3,
		height: 6,
		marginTop: 3,
	},
	dot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		backgroundColor: P.aqua,
	},
	dotMine: {
		backgroundColor: P.ink,
	},
});
